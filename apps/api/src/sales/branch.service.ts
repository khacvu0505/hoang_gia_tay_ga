// The page of one branch on Kinh doanh: a month day by day, the last 12 months, and its hóa đơn. Reads only.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { billView } from '../photos/review.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type BranchDayRow, type BranchMonthRow, branchDaysSql, branchMonthsSql } from './branch.sql.js';
import { barsOf, isDay, monthStart, type Period, periodsTo, sameDayLastYear } from './periods.js';
import { byBranch, vnToday } from './sales.service.js';
import { type CompareRow, compareSql, lastDaySql } from './sales.sql.js';

export const BILLS_A_PAGE = 20;
/** For the Excel file: far more than one branch writes in a month. */
const BILLS_AT_MOST = 3000;
const MONTHS = 12;

const dayBefore = (date: string) => new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10);

/** The two comparisons of a month that is shown up to and including `to`: the month before, and the same month last year. */
export function monthPeriods(to: string): Period[] {
  const month = periodsTo(to).find((p) => p.key === 'month')!;
  return [month, { key: 'year', pairs: month.pairs.map(({ date }) => ({ date, before: sameDayLastYear(date) })) }];
}

/** The last 12 months up to and including `to`, each day next to the same day a year before. */
export function yearOfMonths(to: string): Period {
  const pairs: Period['pairs'] = [];
  for (let d = Date.parse(monthStart(to, 1 - MONTHS)); d <= Date.parse(to); d += 86_400_000) {
    const date = new Date(d).toISOString().slice(0, 10);
    pairs.push({ date, before: sameDayLastYear(date) });
  }
  return { key: 'year', pairs };
}

export type BillsAsked = { from: string; to: string; q: string; page: number; all: boolean };
const isMonth = (s: unknown): s is string => typeof s === 'string' && isDay(`${s}-01`);
export function parseMonth(s: unknown): string | null {
  if (s === undefined || s === '') return null;
  if (!isMonth(s)) throw new BadRequestException('Tháng không đúng.');
  return s;
}
/** ?date= one day, or ?month= the whole month · ?q= · ?page= from 1 · ?all=1 without pages. */
export function parseBills(query: Record<string, unknown>): BillsAsked {
  const { date, month, q, page, all } = query;
  const rest = { q: typeof q === 'string' ? q.trim().slice(0, 50) : '', page: Number(page ?? 1), all: all === '1' };
  if (!Number.isInteger(rest.page) || rest.page < 1 || rest.page > 100_000) throw new BadRequestException('Số trang không đúng.');
  if (date !== undefined) {
    if (!isDay(date)) throw new BadRequestException('Ngày không đúng.');
    return { from: date, to: date, ...rest };
  }
  if (!isMonth(month)) throw new BadRequestException('Tháng không đúng.');
  return { from: `${month}-01`, to: dayBefore(monthStart(`${month}-01`, 1)), ...rest };
}

@Injectable()
export class BranchSalesService {
  constructor(private readonly prisma: PrismaService) {}

  private async branch(code: string) {
    const b = await this.prisma.branch.findUnique({ where: { code }, select: { id: true, code: true, name: true } });
    if (!b) throw new NotFoundException('Không tìm thấy chi nhánh này.');
    return b;
  }

  /** The newest day that is over, over all branches: the same day as on Kinh doanh. */
  private async lastDate(today: string) {
    return (await this.prisma.$queryRaw<{ lastDate: string | null }[]>(lastDaySql(today)))[0].lastDate;
  }

  private async compared(code: string, periods: Period[]) {
    const rows = await this.prisma.$queryRaw<CompareRow[]>(compareSql(periods));
    return periods.map((p) => {
      const before = p.pairs.flatMap((x) => x.before ?? []);
      const { bars } = barsOf(p);
      return { key: p.key, from: p.pairs[0].date, to: p.pairs.at(-1)!.date, beforeFrom: before[0], beforeTo: before.at(-1)!, bars, rows: rows.filter((r) => r.key === p.key && r.code === code) };
    });
  }

  /** One month, the newest without `month`. `before`: the days of the month before, for the table. */
  async month(code: string, month: string | null, today = vnToday()) {
    const branch = await this.branch(code);
    const lastDate = await this.lastDate(today);
    if (!lastDate) return { lastDate, month: null, to: null, days: [], before: [], compare: [] };
    const shown = month ?? lastDate.slice(0, 7);
    if (shown > lastDate.slice(0, 7)) throw new BadRequestException('Tháng này chưa có số liệu.');
    const first = `${shown}-01`;
    const to = shown === lastDate.slice(0, 7) ? lastDate : dayBefore(monthStart(first, 1));
    const [days, before, compare] = await Promise.all([
      this.prisma.$queryRaw<BranchDayRow[]>(branchDaysSql(branch.id, first, to)),
      this.prisma.$queryRaw<BranchDayRow[]>(branchDaysSql(branch.id, monthStart(first, -1), dayBefore(first))),
      this.compared(branch.code, monthPeriods(to)),
    ]);
    return { lastDate, month: shown, to, days, before, compare: compare.map(({ rows, ...p }) => ({ ...p, branches: byBranch(rows, p.bars.length) })) };
  }

  /** `all`: every month with money, for the month picker. `months`: the last 12, each next to the same month a year before. */
  async months(code: string, today = vnToday()) {
    const branch = await this.branch(code);
    const lastDate = await this.lastDate(today);
    if (!lastDate) return { all: [], months: [] };
    const [totals, [year]] = await Promise.all([this.prisma.$queryRaw<BranchMonthRow[]>(branchMonthsSql(branch.id, lastDate)), this.compared(branch.code, [yearOfMonths(lastDate)])]);
    return {
      all: totals.map((t) => t.month),
      months: year.bars.map((bar, i) => {
        const month = bar.from.slice(0, 7);
        const r = year.rows.find((x) => x.bar === i);
        // The total comes from its own query: 29/02 has no day a year before and so no column.
        return { month, bar, total: totals.find((t) => t.month === month)?.revenue ?? null, days: r?.days ?? 0, now: r?.now ?? 0, before: r?.before ?? 0, matched: r?.matched ?? 0 };
      }),
    };
  }

  /** The hóa đơn of a day or a month, newest first. They are never revenue. `undated`: no day could be read, so they are in no month. */
  async bills(code: string, { from, to, q, page, all }: BillsAsked) {
    const branch = await this.branch(code);
    const digits = /^[\d\s.-]+$/.test(q) ? q.replace(/\D/g, '') : '';
    const like = { contains: digits || q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const };
    const base: Prisma.RepairBillWhereInput = { branchId: branch.id, status: { not: 'removed' } };
    const where: Prisma.RepairBillWhereInput = {
      ...base,
      date: { gte: new Date(from), lte: new Date(to) },
      ...(q && { OR: digits ? [{ serial: like }, { plate: like }, { phone: like }] : [{ serial: like }, { customerName: like }] }),
    };
    const size = all ? BILLS_AT_MOST : BILLS_A_PAGE;
    const [total, undated, rows] = await Promise.all([
      this.prisma.repairBill.count({ where }),
      this.prisma.repairBill.count({ where: { ...base, date: null } }),
      this.prisma.repairBill.findMany({ where, orderBy: [{ date: 'desc' }, { serial: 'desc' }, { id: 'desc' }], skip: all ? 0 : (page - 1) * size, take: size, include: { items: { orderBy: { no: 'asc' } }, line: { select: { status: true } } } }),
    ]);
    return { total, undated, bills: rows.map(({ line, ...b }) => ({ ...billView(b), state: !line ? 'loose' : line.status === 'confirmed' ? 'matched' : 'waiting' })) };
  }
}
