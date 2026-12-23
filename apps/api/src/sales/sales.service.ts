import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { barsOf, periodsTo } from './periods.js';
import { type CompareRow, compareSql, type DayRow, daysSql, earlierSql, lastDaySql, oneDaySql, waitingSql } from './sales.sql.js';

/** The calendar day in Vietnam (UTC+7, no daylight saving). */
export const vnToday = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  async days(today = vnToday()): Promise<{ lastDate: string | null; days: DayRow[]; earlier: DayRow[]; waiting: { lines: number; money: number } }> {
    const [[last], [waiting]] = await Promise.all([
      this.prisma.$queryRaw<{ lastDate: string | null }[]>(lastDaySql(today)),
      this.prisma.$queryRaw<{ lines: number; money: number }[]>(waitingSql()),
    ]);
    const lastDate = last.lastDate;
    if (!lastDate) return { lastDate, days: [], earlier: [], waiting };
    const [days, earlier] = await Promise.all([this.prisma.$queryRaw<DayRow[]>(daysSql(lastDate)), this.prisma.$queryRaw<DayRow[]>(earlierSql(lastDate))]);
    return { lastDate, days, earlier, waiting };
  }

  /** Every branch that has a sổ thu page for this day. */
  day(date: string): Promise<DayRow[]> {
    return this.prisma.$queryRaw<DayRow[]>(oneDaySql(date));
  }

  /** The periods that end on `date`, each next to the one before it, per branch. */
  async compare(date: string) {
    const periods = periodsTo(date);
    const rows = await this.prisma.$queryRaw<CompareRow[]>(compareSql(periods));
    return periods.map((p) => {
      const before = p.pairs.flatMap((x) => x.before ?? []);
      const { bars } = barsOf(p);
      return { key: p.key, from: p.pairs[0].date, to: date, beforeFrom: before[0], beforeTo: before.at(-1)!, bars, branches: byBranch(rows.filter((r) => r.key === p.key), bars.length) };
    });
  }
}

type BranchPeriod = { code: string; total: number; days: number; now: number; before: number; matched: number; bars: [now: number, before: number][] };

/** Adds the columns of each branch up, so the totals and the chart can never differ. */
export function byBranch(rows: CompareRow[], bars: number): BranchPeriod[] {
  const out = new Map<string, BranchPeriod>();
  for (const r of rows) {
    let b = out.get(r.code);
    if (!b) out.set(r.code, (b = { code: r.code, total: 0, days: 0, now: 0, before: 0, matched: 0, bars: Array.from({ length: bars }, () => [0, 0]) }));
    for (const k of ['total', 'days', 'now', 'before', 'matched'] as const) b[k] += r[k];
    if (r.bar >= 0) b.bars[r.bar] = [r.now, r.before];
  }
  return [...out.values()];
}
