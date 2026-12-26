// The page of one branch on Kinh doanh: a month day by day, the last 12 months, and its hóa đơn. Reads only.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { billView } from '../photos/review.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type BillDayRow, billDaysSql, type BranchDayRow, type BranchMonthRow, branchDaysSql, branchMonthsSql, undatedBillsSql } from './branch.sql.js';
import { barsOf, isDay, monthStart, type Period, periodsTo, sameDayLastYear } from './periods.js';
import { byBranch, vnToday } from './sales.service.js';
import { type CompareRow, compareSql, lastDaySql } from './sales.sql.js';

export const BILLS_A_PAGE = 20;
/** For the Excel file: far more than one branch writes in a month. */
const BILLS_AT_MOST = 3000;
const MONTHS = 12;

/** A year: more days are looked at by month. */
const MOST_DAYS = 366;

const daysBack = (date: string, n: number) => new Date(Date.parse(date) - n * 86_400_000).toISOString().slice(0, 10);
const dayBefore = (date: string) => daysBack(date, 1);
/** Both days included. */
const daysIn = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;

/** The two comparisons of a month that is shown up to and including `to`: the month before, and the same month last year. */
export function monthPeriods(to: string): Period[] {
  const month = periodsTo(to).find((p) => p.key === 'month')!;
  return [month, { key: 'year', pairs: month.pairs.map(({ date }) => ({ date, before: sameDayLastYear(date) })) }];
}

/** Any days, against as many days just before them, and against the same days last year. The keys only choose the columns, which the page does not use here. */
export function rangePeriods(from: string, to: string): Period[] {
  const n = daysIn(from, to);
  const dates = Array.from({ length: n }, (_, i) => daysBack(to, n - 1 - i));
  return [
    { key: 'days7', pairs: dates.map((date) => ({ date, before: daysBack(date, n) })) },
    { key: 'year', pairs: dates.map((date) => ({ date, before: sameDayLastYear(date) })) },
  ];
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
/** ?from=&to=, both days included. null = not asked for. */
export function parseRange(from: unknown, to: unknown): { from: string; to: string } | null {
  if (from === undefined && to === undefined) return null;
  if (!isDay(from) || !isDay(to) || from > to) throw new BadRequestException('Khoảng ngày không đúng.');
  if (daysIn(from, to) > MOST_DAYS) throw new BadRequestException(`Chỉ xem được tối đa ${MOST_DAYS} ngày một lần.`);
  return { from, to };
}
/** ?date= one day, ?from=&to= some days, or ?month= the whole month · ?q= · ?page= from 1 · ?all=1 without pages. */
export function parseBills(query: Record<string, unknown>): BillsAsked {
  const { date, from, to, month, q, page, all } = query;
  const rest = { q: typeof q === 'string' ? q.trim().slice(0, 50) : '', page: Number(page ?? 1), all: all === '1' };
  if (!Number.isInteger(rest.page) || rest.page < 1 || rest.page > 100_000) throw new BadRequestException('Số trang không đúng.');
  if (date !== undefined) {
    if (!isDay(date)) throw new BadRequestException('Ngày không đúng.');
    return { from: date, to: date, ...rest };
  }
  const range = parseRange(from, to);
  if (range) return { ...range, ...rest };
  if (!isMonth(month)) throw new BadRequestException('Tháng không đúng.');
  return { from: `${month}-01`, to: dayBefore(monthStart(`${month}-01`, 1)), ...rest };
}

/** No approved sổ thu at all yet. */
const NOTHING = { lastDate: null, month: null, from: null, to: null, days: [], before: [], compare: [] };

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
    if (!lastDate) return { ...NOTHING, lastDate };
    const shown = month ?? lastDate.slice(0, 7);
    if (shown > lastDate.slice(0, 7)) throw new BadRequestException('Tháng này chưa có số liệu.');
    const first = `${shown}-01`;
    const to = shown === lastDate.slice(0, 7) ? lastDate : dayBefore(monthStart(first, 1));
    return { lastDate, month: shown as string | null, from: first, to, ...(await this.shown(branch, first, to, monthStart(first, -1), monthPeriods(to))) };
  }

  /** The days a person chose, in the same shape. `before`: as many days just before them. */
  async range(code: string, { from, to }: { from: string; to: string }, today = vnToday()) {
    const branch = await this.branch(code);
    const lastDate = await this.lastDate(today);
    if (!lastDate) return { ...NOTHING, lastDate };
    if (to > lastDate) throw new BadRequestException(`Mới có số liệu đến ngày ${lastDate.split('-').reverse().join('/')}.`);
    return { lastDate, month: null, from, to, ...(await this.shown(branch, from, to, daysBack(from, daysIn(from, to)), rangePeriods(from, to))) };
  }

  private async shown(branch: { id: number; code: string }, from: string, to: string, beforeFrom: string, periods: Period[]) {
    const [days, before, compare] = await Promise.all([
      this.prisma.$queryRaw<BranchDayRow[]>(branchDaysSql(branch.id, from, to)),
      this.prisma.$queryRaw<BranchDayRow[]>(branchDaysSql(branch.id, beforeFrom, dayBefore(from))),
      this.compared(branch.code, periods),
    ]);
    return { days, before, compare: compare.map(({ rows, ...p }) => ({ ...p, branches: byBranch(rows, p.bars.length) })) };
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

  /**
   * The hóa đơn of a day or a month, newest first. They are never revenue. `undated`: no day is known, so they are in no month.
   * `paperDate`: the day read from the paper, only when it is not the day of the sổ thu it is shown under.
   */
  async bills(code: string, { from, to, q, page, all }: BillsAsked) {
    const branch = await this.branch(code);
    const [found, [undated]] = await Promise.all([
      this.prisma.$queryRaw<BillDayRow[]>(billDaysSql(branch.id, { from, to, q })),
      this.prisma.$queryRaw<{ n: number }[]>(undatedBillsSql(branch.id)),
    ]);
    const size = all ? BILLS_AT_MOST : BILLS_A_PAGE;
    const shown = found.slice(all ? 0 : (page - 1) * size).slice(0, size);
    const rows = await this.prisma.repairBill.findMany({ where: { id: { in: shown.map((x) => x.id) } }, include: { items: { orderBy: { no: 'asc' } }, line: { select: { status: true } } } });
    const byId = new Map(rows.map((b) => [b.id, b]));
    const bills = shown.flatMap(({ id, date }) => {
      const row = byId.get(id);
      if (!row) return []; // gone since the first question
      const { line, ...b } = row;
      const view = billView(b);
      return { ...view, date, paperDate: view.date === date ? null : view.date, state: !line ? 'loose' : line.status === 'confirmed' ? 'matched' : 'waiting' };
    });
    return { total: found.length, undated: undated.n, bills };
  }
}
