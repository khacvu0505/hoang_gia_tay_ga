// "Sửa" on one day of one person. The answer lies on the day in core.day_mark, like a choice in a bảng công tháng:
// the punches and what the sheet said are kept, so it can always be taken back.
import { BadRequestException, Injectable } from '@nestjs/common';
import { branchOn } from '../catalog/branch-on.js';
import { asDate, ymd } from '../catalog/catalog.input.js';
import type { Prisma } from '../generated/prisma/client.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TZ } from '../summary/daily.sql.js';
import { checkRange, localDate, SummaryService } from '../summary/summary.service.js';
import { type SavedDay, typeDay, untypeDay } from './month.choices.js';

export type DayInput = { kind: 'full' | 'half' | 'off' | 'absent'; branchId: number; /** "HH:MM", only with full. */ at: string | null };

const AT_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseDay(body: unknown): DayInput {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const { kind, branchId } = b;
  if (kind !== 'full' && kind !== 'half' && kind !== 'off' && kind !== 'absent') throw new BadRequestException('kind must be full, half, off or absent.');
  if (!Number.isInteger(branchId) || (branchId as number) < 1) throw new BadRequestException('branchId must be a number.');
  const at = b.at ?? null;
  if (at !== null && (typeof at !== 'string' || !AT_RE.test(at))) throw new BadRequestException('Giờ vào phải có dạng 07:30.');
  return { kind, branchId: branchId as number, at: kind === 'full' ? at : null };
}

@Injectable()
export class DayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: SummaryService,
  ) {}

  /** null: take back what was typed ("Bỏ sửa"). */
  async save(staffId: number, date: string, input: DayInput | null): Promise<{ ok: true }> {
    checkRange(date, date);
    if (date > localDate(new Date())) throw new BadRequestException('Ngày này chưa tới.');
    const day = asDate(date);
    await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, 'core.day_mark');
      const s = await tx.staff.findUnique({ where: { id: staffId }, select: { branchId: true, startDate: true, endDate: true, moves: { select: { date: true, fromBranchId: true } } } });
      if (!s) throw new BadRequestException('Không tìm thấy nhân viên này.');
      const o = await tx.dayMark.findUnique({ where: { staffId_date: { staffId, date: day } } });
      const old: SavedDay | null = o && { ...o, date };
      let next: SavedDay | null;
      if (!input) next = old && untypeDay(old);
      else {
        const home = branchOn({ branch: s.branchId, moves: s.moves.map((m) => ({ date: m.date, fromBranch: m.fromBranchId })) }, date).now;
        await this.check(tx, s, home, date, input);
        const punch = await this.firstPunch(tx, staffId, date);
        if (input.kind === 'absent' && punch) throw new BadRequestException('Ngày này máy có lượt chấm nên không ghi Vắng được. Hãy chọn Nghỉ.');
        next = typeDay({ staffId, date, home }, old, { ...input, at: punch?.at === input.at ? null : input.at });
      }
      if (!next) await tx.dayMark.deleteMany({ where: { staffId, date: day } });
      else {
        const { staffId: _s, date: _d, ...data } = next;
        const row = {
          kind: data.kind as Prisma.DayMarkUncheckedCreateInput['kind'], branchId: data.branchId, gridBranchId: data.gridBranchId, lateAt: data.lateAt, choice: data.choice,
          fileKind: data.fileKind as Prisma.DayMarkUncheckedCreateInput['fileKind'], fileBranchId: data.fileBranchId, fileLateAt: data.fileLateAt,
        };
        await tx.dayMark.upsert({ where: { staffId_date: { staffId, date: day } }, create: { staffId, date: day, ...row }, update: row });
      }
    });
    await this.summary.rebuild(date, date);
    return { ok: true };
  }

  private async check(tx: Prisma.TransactionClient, s: { startDate: Date | null; endDate: Date | null }, home: number, date: string, input: DayInput): Promise<void> {
    if ((s.startDate && date < ymd(s.startDate)) || (s.endDate && date > ymd(s.endDate))) throw new BadRequestException('Ngày này nằm ngoài thời gian làm việc của nhân viên.');
    if (!(await tx.branch.findUnique({ where: { id: input.branchId }, select: { id: true } }))) throw new BadRequestException('Không tìm thấy chi nhánh này.');
    const day = asDate(date);
    const closed = await tx.branchClosure.findFirst({ where: { dateFrom: { lte: day }, dateTo: { gte: day }, OR: [{ branchId: null }, { branchId: home }] }, select: { reason: true } });
    if (closed) throw new BadRequestException(`Chi nhánh nghỉ ngày này (${closed.reason}) nên không tính công. Xem ở Lịch nghỉ chi nhánh.`);
  }

  /** `at`: the first "in", null when there is only an "out". */
  private async firstPunch(tx: Prisma.TransactionClient, staffId: number, date: string): Promise<{ at: string | null } | null> {
    const [r] = await tx.$queryRaw<{ n: number; at: string | null }[]>`
      SELECT count(*)::int AS n, to_char(min(punch_at) FILTER (WHERE type = 'in') AT TIME ZONE ${TZ}, 'HH24:MI') AS at
      FROM core.punch WHERE staff_id = ${staffId}
        AND punch_at >= (${date}::date::timestamp AT TIME ZONE ${TZ}) AND punch_at < ((${date}::date + 1)::timestamp AT TIME ZONE ${TZ})`;
    return r?.n ? { at: r.at } : null;
  }
}
