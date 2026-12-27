import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ErrorsService, type CodeKind, type RetryResult } from '../errors/errors.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { localDate, SummaryService } from '../summary/summary.service.js';
import { branchOn, staffOn } from './branch-on.js';
import { asDate, BEGINNING, changedFrom, ymd, type AliasInput, type BranchInput, type StaffCreate, type StaffUpdate, TEMP_CODE } from './catalog.input.js';

/** What a rebuild did; the change itself is saved either way. */
export type Rebuilt = { from: string; to: string } | { error: string } | null;

export type StaffRow = {
  id: number;
  code: string;
  name: string;
  /** Today. */
  branch: { id: number; code: string; name: string };
  /** A move that is written down but has not begun. */
  next: { date: string; branch: { id: number; code: string; name: string } } | null;
  startDate: string | null;
  endDate: string | null;
  aliases: { id: number; code: string }[];
  /** The ones that have begun, newest first: until the day before `date` the person worked at `fromBranch`. */
  moves: { date: string; fromBranch: string }[];
  /** No punch yet, so the person can be deleted (a typing mistake). */
  canDelete: boolean;
};

export type BranchRow = {
  id: number;
  code: string;
  name: string;
  staffCount: number;
  lastDay: string | null;
  aliases: { id: number; code: string }[];
  canDelete: boolean;
};

export const LOCK = 'core.catalog';
const vn = (d: string) => d.split('-').reverse().join('/');
const orNull = (d: string | null) => (d === null ? null : asDate(d));

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: SummaryService,
    private readonly errors: ErrorsService,
  ) {}

  // ---------- branches ----------

  async branches(): Promise<BranchRow[]> {
    const today = localDate(new Date());
    return this.prisma.$queryRaw<BranchRow[]>`
      SELECT b.id, b.code, b.name,
             (SELECT count(*)::int FROM ${staffOn(today)} s WHERE s.branch_id = b.id AND (s.end_date IS NULL OR s.end_date >= ${today}::date)) AS "staffCount",
             (SELECT to_char(max(d.date), 'YYYY-MM-DD') FROM mart.daily_branch d WHERE d.branch_id = b.id AND d.source_status = 'received') AS "lastDay",
             COALESCE((SELECT json_agg(json_build_object('id', a.id, 'code', a.code) ORDER BY a.code) FROM core.code_alias a WHERE a.branch_id = b.id), '[]') AS aliases,
             NOT (EXISTS (SELECT 1 FROM core.staff s WHERE s.branch_id = b.id)
               OR EXISTS (SELECT 1 FROM core.punch p WHERE p.branch_id = b.id)
               OR EXISTS (SELECT 1 FROM core.day_mark k WHERE b.id IN (k.branch_id, k.grid_branch_id, k.file_branch_id))
               OR EXISTS (SELECT 1 FROM core.rule r WHERE r.branch_id = b.id)
               OR EXISTS (SELECT 1 FROM core.branch_closure c WHERE c.branch_id = b.id)
               OR EXISTS (SELECT 1 FROM core.staff_move m WHERE m.from_branch_id = b.id)
               OR EXISTS (SELECT 1 FROM core.app_user u WHERE u.branch_id = b.id)
               OR EXISTS (SELECT 1 FROM raw.upload_file f WHERE f.branch_id = b.id)
               OR EXISTS (SELECT 1 FROM raw.photo h WHERE h.branch_id = b.id)) AS "canDelete"
      FROM core.branch b
      ORDER BY b.code`;
  }

  /** Adds a branch, then retries error rows that were waiting for its code. */
  async createBranch(input: BranchInput) {
    const { id } = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, LOCK);
      await this.checkFree(tx, 'branch', input.code);
      return tx.branch.create({ data: input, select: { id: true } });
    });
    return { id, retry: await this.errors.retry('branch', input.code) };
  }

  async renameBranch(id: number, name: string) {
    const res = await this.prisma.branch.updateMany({ where: { id }, data: { name } });
    if (res.count === 0) throw new NotFoundException('Không tìm thấy chi nhánh này.');
    return { id };
  }

  /** Only a branch nothing refers to. A branch with a rule must stay: deleting it would make that rule apply to everyone. */
  async removeBranch(id: number) {
    await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, LOCK);
      const b = await tx.branch.findUnique({
        where: { id },
        select: { _count: { select: { staff: true, punches: true, rules: true, closures: true, movesOut: true, users: true, files: true, photos: true, marks: true, gridMarks: true } } },
      });
      if (!b) throw new NotFoundException('Không tìm thấy chi nhánh này.');
      if (Object.values(b._count).some((n) => n > 0)) {
        throw new ConflictException('Chi nhánh này đang có nhân viên, lượt chấm, bảng công, quy tắc, ngày nghỉ, file, ảnh hoặc tài khoản nên không xoá được.');
      }
      await tx.dailyBranch.deleteMany({ where: { branchId: id } });
      await tx.branch.delete({ where: { id } });
    });
    return { id };
  }

  // ---------- staff ----------

  async staff(): Promise<StaffRow[]> {
    const today = localDate(new Date());
    const [rows, punched] = await Promise.all([
      this.prisma.staff.findMany({
        orderBy: { code: 'asc' },
        select: {
          id: true, code: true, name: true, startDate: true, endDate: true,
          branch: { select: { id: true, code: true, name: true } },
          aliases: { select: { id: true, code: true }, orderBy: { code: 'asc' } },
          moves: { select: { date: true, fromBranch: { select: { id: true, code: true, name: true } } }, orderBy: { date: 'desc' } },
        },
      }),
      this.prisma.$queryRaw<{ id: number }[]>`SELECT staff_id AS id FROM core.punch UNION SELECT staff_id FROM core.day_mark`,
    ]);
    const has = new Set(punched.map((p) => p.id));
    return rows.map(({ startDate, endDate, branch, moves, ...s }) => {
      const { now, next } = branchOn({ branch, moves }, today);
      return {
        ...s,
        branch: now,
        next,
        startDate: startDate && ymd(startDate),
        endDate: endDate && ymd(endDate),
        moves: moves.map((m) => ({ date: ymd(m.date), fromBranch: m.fromBranch.code })).filter((m) => m.date <= today),
        canDelete: !has.has(s.id),
      };
    });
  }

  /** Adds a person, retries error rows that were waiting for this code, then rebuilds from the first working day. */
  async createStaff(input: StaffCreate) {
    const { startDate, endDate, ...data } = input;
    const { id } = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, LOCK);
      await this.checkBranch(tx, input.branchId);
      await this.checkFree(tx, 'staff', input.code);
      return tx.staff.create({ data: { ...data, startDate: orNull(startDate), endDate: orNull(endDate) }, select: { id: true } });
    });
    const retry = await this.errors.retry('staff', input.code);
    return { id, retry, rebuilt: await this.rebuild(startDate ?? BEGINNING) };
  }

  async updateStaff(id: number, input: StaffUpdate) {
    const { name, branchId, moveDate, startDate, endDate } = input;
    let newCode: string | undefined;
    const from = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, LOCK);
      const old = await tx.staff.findUnique({ where: { id }, select: { code: true, branchId: true, startDate: true, endDate: true, moves: { select: { date: true, fromBranchId: true } } } });
      if (!old) throw new NotFoundException('Không tìm thấy nhân viên này.');
      const { now, next } = branchOn({ branch: old.branchId, moves: old.moves.map((m) => ({ date: m.date, fromBranch: m.fromBranchId })) }, localDate(new Date()));
      if (next && branchId !== now) throw new ConflictException(`Người này đã có lịch chuyển chi nhánh từ ngày ${vn(next.date)}. Huỷ lịch đó trước.`);
      if (next && endDate && endDate < next.date) throw new ConflictException(`Người này có lịch chuyển chi nhánh ngày ${vn(next.date)}, sau ngày làm cuối. Huỷ lịch đó trước.`);
      if (input.code !== undefined && input.code !== old.code) {
        if (!TEMP_CODE.test(old.code)) throw new BadRequestException('Chỉ đổi được mã tạm (TAM…). Mã khác thêm ở "Mã khác".');
        await this.checkFree(tx, 'staff', input.code);
        newCode = input.code;
      }
      const moved = branchId !== now;
      if (moved) {
        if (moveDate && endDate && moveDate > endDate) throw new BadRequestException('Ngày chuyển phải trước ngày làm cuối.');
        await this.checkBranch(tx, branchId);
        await this.saveMove(tx, id, now, branchId, moveDate);
      }
      await tx.staff.update({ where: { id }, data: { name, ...(newCode !== undefined && { code: newCode }), ...(moved && { branchId }), startDate: orNull(startDate), endDate: orNull(endDate) } });
      return changedFrom({ branchId: now, startDate: old.startDate && ymd(old.startDate), endDate: old.endDate && ymd(old.endDate) }, input);
    });
    if (newCode !== undefined) await this.errors.retry('staff', newCode);
    return { id, rebuilt: from === null ? null : await this.rebuild(from) };
  }

  private async saveMove(tx: Prisma.TransactionClient, staffId: number, fromBranchId: number, toBranchId: number, date: string | null) {
    if (date === null) {
      await tx.staffMove.deleteMany({ where: { staffId } }); // "always worked there"
      return;
    }
    const last = await tx.staffMove.findFirst({ where: { staffId }, orderBy: { date: 'desc' } });
    const lastDay = last && ymd(last.date);
    if (lastDay && date < lastDay) {
      throw new BadRequestException(`Người này đã chuyển chi nhánh ngày ${vn(lastDay)}. Chọn ngày sau đó.`);
    }
    if (last && lastDay === date) {
      // Correcting today's move: the branch before that day stays the same. Back to it = no move at all.
      if (last.fromBranchId === toBranchId) await tx.staffMove.delete({ where: { id: last.id } });
      return;
    }
    await tx.staffMove.create({ data: { staffId, fromBranchId, date: asDate(date) } });
  }

  /** Huỷ lịch chuyển: only while its day has not come. After that the person really worked there: a new move is the way back. */
  async cancelMove(id: number) {
    const from = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, LOCK);
      const today = asDate(localDate(new Date()));
      const [first] = await tx.staffMove.findMany({ where: { staffId: id, date: { gt: today } }, orderBy: { date: 'asc' } });
      if (!first) throw new ConflictException('Không còn lịch chuyển nào sắp tới. Tải lại trang để xem.');
      await tx.staffMove.deleteMany({ where: { staffId: id, date: { gt: today } } });
      await tx.staff.update({ where: { id }, data: { branchId: first.fromBranchId } });
      return ymd(first.date);
    });
    return { id, rebuilt: await this.rebuild(from) };
  }

  /** Only a person without punches or marks in a monthly grid (a typing mistake). Someone who left gets a last working day instead. */
  async removeStaff(id: number) {
    await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, LOCK);
      const s = await tx.staff.findUnique({ where: { id }, select: { _count: { select: { punches: true, marks: true } } } });
      if (!s) throw new NotFoundException('Không tìm thấy nhân viên này.');
      if (s._count.punches > 0 || s._count.marks > 0) throw new ConflictException('Người này đã có lượt chấm hoặc bảng công nên không xoá được. Nếu đã nghỉ việc, hãy đặt ngày làm cuối.');
      if (await tx.payLine.count({ where: { staffId: id } })) throw new ConflictException('Người này đã có lương nên không xoá được. Nếu đã nghỉ việc, hãy đặt ngày làm cuối.');
      await tx.staff.delete({ where: { id } });
    });
    return { id, rebuilt: await this.rebuild(BEGINNING) };
  }

  // ---------- other codes ----------

  /** "This code is also that person / branch", then retries the error rows that were waiting for it. */
  async addAlias({ kind, code, targetId }: AliasInput): Promise<{ id: number; retry: RetryResult }> {
    const { id } = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, LOCK);
      await this.checkFree(tx, kind, code);
      if (kind === 'branch') await this.checkBranch(tx, targetId);
      else if (!(await tx.staff.findUnique({ where: { id: targetId }, select: { id: true } }))) throw new BadRequestException('Không tìm thấy nhân viên này.');
      return tx.codeAlias.create({ data: { kind, code, ...(kind === 'staff' ? { staffId: targetId } : { branchId: targetId }) }, select: { id: true } });
    });
    return { id, retry: await this.errors.retry(kind, code) };
  }

  /** New rows with this code are asked about on Cần xử lý again; punches already taken in stay. */
  async removeAlias(id: number) {
    const res = await this.prisma.codeAlias.deleteMany({ where: { id } });
    if (res.count === 0) throw new NotFoundException('Không tìm thấy mã này.');
    return { id };
  }

  // ---------- shared ----------

  private async checkBranch(tx: Prisma.TransactionClient, id: number) {
    if (!(await tx.branch.findUnique({ where: { id }, select: { id: true } }))) throw new BadRequestException('Không tìm thấy chi nhánh này.');
  }

  /** A code means one person / one branch. Capital letters do not make it another code. */
  private async checkFree(tx: Prisma.TransactionClient, kind: CodeKind, code: string) {
    const same = { equals: code, mode: 'insensitive' as const };
    const owner =
      kind === 'staff'
        ? await tx.staff.findFirst({ where: { code: same }, select: { code: true, name: true } })
        : await tx.branch.findFirst({ where: { code: same }, select: { code: true, name: true } });
    if (owner) throw new ConflictException(`Mã ${code} đã có: ${owner.code} – ${owner.name}.`);
    const alias = await tx.codeAlias.findFirst({
      where: { kind, code: same },
      select: { staff: { select: { code: true, name: true } }, branch: { select: { code: true, name: true } } },
    });
    const used = alias?.staff ?? alias?.branch;
    if (used) throw new ConflictException(`Mã ${code} đang là mã khác của ${used.code} – ${used.name}.`);
  }

  private async rebuild(from: string): Promise<Rebuilt> {
    try {
      return await this.summary.rebuildData(from);
    } catch (e) {
      return { error: (e as Error).message };
    }
  }
}
