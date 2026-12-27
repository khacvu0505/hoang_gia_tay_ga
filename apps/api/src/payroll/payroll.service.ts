// Bảng lương: one month at a time, for the whole company. See plans/2026-12-26-payroll.md
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { asDate, ymd } from '../catalog/catalog.input.js';
import { branchOn } from '../catalog/branch-on.js';
import { DashboardService } from '../dashboard/dashboard.service.js';
import type { PayLine, Prisma } from '../generated/prisma/client.js';
import { loadLookup } from '../ingest/lookup.js';
import { UploadFormatError } from '../ingest/parse.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { localDate } from '../summary/summary.service.js';
import { buildRows, DEFAULT_RULE, lastDay, type PayRow, type Person, seen, whyNot } from './book.js';
import type { Rule } from './calc.js';
import type { Line } from './input.js';
import { branchKey, readPaySheets, type SheetRow } from './pay-sheet.js';

export type PayBook = {
  month: string;
  rule: Rule;
  /** The month is over: only then it can be closed. */
  over: boolean;
  closed: { at: string; by: string } | null;
  /** Days that are over and have no attendance at all. */
  emptyDays: string[];
  rows: PayRow[];
};
export type PayPreview = {
  sheets: string[];
  sheet: string | null;
  month: string | null;
  missing: string[];
  absent: (keyof Line)[];
  problems: string[];
  /** staffId null: this code is not in the staff list. branchId: the branch the file names, when we know it. */
  rows: (SheetRow & { staffId: number | null; branchId: number | null })[];
};

const LOCK = 'payroll';
const first = (month: string) => asDate(`${month}-01`);
const vn = (month: string) => month.split('-').reverse().join('/');
const lineOf = ({ staffId: _s, month: _m, ...line }: PayLine): Line => line;

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dashboard: DashboardService,
  ) {}

  async book(month: string): Promise<PayBook> {
    const closed = await this.prisma.payMonth.findUnique({ where: { month: first(month) } });
    if (closed) return { ...(closed.data as unknown as Omit<PayBook, 'closed'>), closed: { at: closed.closedAt.toISOString(), by: closed.closedBy } };
    return { ...(await this.live(month)), closed: null };
  }

  private async live(month: string): Promise<Omit<PayBook, 'closed'>> {
    const [from, end] = [first(month), lastDay(month)];
    const [people, attendance, saved, before, rule] = await Promise.all([
      this.people(from, end),
      this.dashboard.month(month),
      this.prisma.payLine.findMany({ where: { month: from } }),
      this.prisma.payLine.findMany({ where: { month: { lt: from } }, orderBy: { month: 'desc' }, distinct: ['staffId'] }),
      this.rule(month),
    ]);
    const now = new Set(attendance.people.filter(seen).map((p) => p.staffId));
    const full = await this.wholeMonth(before.filter((l) => !now.has(l.staffId)));
    const rows = buildRows({
      month, people, rule, attendance: attendance.people,
      saved: new Map(saved.map((l) => [l.staffId, lineOf(l)])),
      before: new Map(before.map((l) => [l.staffId, { month: ymd(l.month).slice(0, 7), line: lineOf(l), full: full.has(l.staffId) }])),
    });
    return { month, rule, over: end < localDate(new Date()), emptyDays: attendance.emptyDays, rows };
  }

  /** Who was paid with "0 days off" and had no attendance in that month. With attendance the 0 was a correction of that month only. */
  private async wholeMonth(lines: PayLine[]): Promise<Set<number>> {
    const typed = lines.filter((l) => l.off === 0 && l.work === null);
    const months = [...new Set(typed.map((l) => ymd(l.month).slice(0, 7)))];
    const there = new Map(await Promise.all(months.map(async (m) => [m, new Set((await this.dashboard.month(m)).people.filter(seen).map((p) => p.staffId))] as const)));
    return new Set(typed.filter((l) => !there.get(ymd(l.month).slice(0, 7))!.has(l.staffId)).map((l) => l.staffId));
  }

  /** Everybody who belonged to the company on at least one day of the month, at the branch of its last day. */
  private async people(from: Date, end: string): Promise<Person[]> {
    const rows = await this.prisma.staff.findMany({
      where: { AND: [{ OR: [{ startDate: null }, { startDate: { lte: asDate(end) } }] }, { OR: [{ endDate: null }, { endDate: { gte: from } }] }] },
      select: { id: true, code: true, name: true, startDate: true, endDate: true, branch: { select: { id: true, code: true } }, moves: { select: { date: true, fromBranch: { select: { id: true, code: true } } } } },
    });
    return rows
      .map(({ branch, moves, startDate, endDate, ...s }) => {
        const at = branchOn({ branch, moves }, end).now;
        return { ...s, branchId: at.id, branch: at.code, startDate: startDate && ymd(startDate), endDate: endDate && ymd(endDate) };
      })
      .sort((a, b) => a.branch.localeCompare(b.branch) || a.code.localeCompare(b.code));
  }

  private async rule(month: string): Promise<Rule> {
    const r = await this.prisma.payRule.findFirst({ where: { month: { lte: first(month) } }, orderBy: { month: 'desc' }, select: { stdDays: true, freeOff: true, factor: true, lateFine: true } });
    return r ?? DEFAULT_RULE;
  }

  /** Replaces what is saved for these people in this month; nobody else is touched. */
  async saveLines(month: string, lines: (Line & { staffId: number })[]) {
    const ids = lines.map((l) => l.staffId);
    const people = await this.whileOpen(month, async (tx) => {
      const found = await tx.staff.findMany({ where: { id: { in: ids } }, select: { code: true, name: true } });
      if (found.length !== ids.length) throw new BadRequestException('Có người không còn trong danh sách nhân sự. Hãy tải lại trang.');
      await tx.payLine.deleteMany({ where: { month: first(month), staffId: { in: ids } } });
      await tx.payLine.createMany({ data: lines.map((l) => ({ ...l, month: first(month) })) });
      return found;
    });
    return { month, people: people.length, name: people.length === 1 ? `${people[0].code} ${people[0].name}` : null };
  }

  /** From this month on, until a later month has its own. */
  async saveRule(month: string, rule: Rule) {
    await this.whileOpen(month, (tx) => tx.payRule.upsert({ where: { month: first(month) }, create: { month: first(month), ...rule }, update: rule }));
    return { month };
  }

  async close(month: string, by: string) {
    await this.whileOpen(month, async (tx) => {
      const book = await this.live(month);
      const why = whyNot(book.rows, book.over);
      if (why) throw new ConflictException(why);
      const data = { ...book, rows: book.rows.filter((r) => r.pay) };
      await tx.payMonth.create({ data: { month: first(month), closedBy: by, data: data as unknown as Prisma.InputJsonValue } });
    });
    return { month };
  }

  async reopen(month: string) {
    const { count } = await this.prisma.payMonth.deleteMany({ where: { month: first(month) } });
    if (!count) throw new ConflictException(`Lương tháng ${vn(month)} chưa chốt.`);
    return { month };
  }

  /** One change at a time, and none in a closed month. */
  private whileOpen<T>(month: string, run: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        await lockFor(tx, LOCK);
        if (await tx.payMonth.findUnique({ where: { month: first(month) }, select: { month: true } })) throw new ConflictException(`Lương tháng ${vn(month)} đã chốt nên không sửa được.`);
        return run(tx);
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  }

  /** How the client's file is read. Saves nothing and keeps nothing. */
  async preview(bytes: Buffer, sheet?: string): Promise<PayPreview> {
    let found;
    try {
      found = await readPaySheets(bytes);
    } catch (e) {
      throw e instanceof UploadFormatError ? new BadRequestException(e.message) : e;
    }
    if (!found.length) throw new BadRequestException('Không thấy bảng lương trong file này. Bảng lương cần có cột "Mã NV" và cột "Lương cơ bản".');
    const sheets = found.map((s) => s.sheet);
    const s = sheet === undefined && found.length > 1 ? undefined : found.find((x) => x.sheet === (sheet ?? sheets[0]));
    if (!s) {
      if (sheet !== undefined) throw new BadRequestException('Không thấy trang tính này trong file.');
      return { sheets, sheet: null, month: null, missing: [], absent: [], problems: [], rows: [] };
    }
    const lookup = await loadLookup(this.prisma);
    const branches = new Map([...lookup.branches].map(([code, id]) => [branchKey(code), id]));
    // "nv047" is NV047, as in the staff list: the same code in other letters cannot be added there.
    const anyCase = new Map([...lookup.staff].map(([code, s]) => [code.toUpperCase(), s]));
    // Two codes of the file can be the same person ("Mã khác"): only the first is kept.
    const taken = new Map<number, string>();
    const problems = [...s.problems];
    const rows = s.rows.flatMap((r) => {
      const staffId = (lookup.staff.get(r.code) ?? anyCase.get(r.code.toUpperCase()))?.id ?? null;
      const other = staffId === null ? undefined : taken.get(staffId);
      if (other !== undefined) {
        problems.push(`Dòng ${r.row} (${r.code}): cùng một người với ${other}, dòng sau không được đọc.`);
        return [];
      }
      if (staffId !== null) taken.set(staffId, r.code);
      return [{ ...r, staffId, branchId: branches.get(branchKey(r.branch)) ?? null }];
    });
    return { sheets, sheet: s.sheet, month: s.month, missing: s.missing, absent: s.absent, problems, rows };
  }
}
