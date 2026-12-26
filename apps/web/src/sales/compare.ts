// The comparing card on Kinh doanh: the last 3 days, 7 days, month, quarter and year, each against the one before (GET /sales/compare). Money in đồng.
import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { api } from '../api';
import { money } from './sales';

export type PeriodKey = 'days3' | 'days7' | 'month' | 'quarter' | 'year';
/** `total` = every day; `now` and `before` = only the days this branch has a sổ thu for in both periods. */
export type BranchPeriod = { code: string; total: number; days: number; now: number; before: number; matched: number; bars: [now: number, before: number][] };
/** One pair of columns: a day, 7 days of the month, or a month. */
export type Bar = { from: string; to: string; beforeFrom: string; beforeTo: string };
export type Period = { key: PeriodKey; from: string; to: string; beforeFrom: string; beforeTo: string; bars: Bar[]; branches: BranchPeriod[] };
/** `change`: 0.05 = 5% more; null = too little to compare, then `now` is the whole period. */
export type CompareLine = { key: PeriodKey; name: string; dates: string; datesBefore: string; now: number | null; before: number | null; change: number | null; days: number; matched: number };

/** `title` says what stands next to what: "kỳ trước" alone was read as "last month" (user, 23/12). */
export const PERIOD_NAME: Record<PeriodKey, { tab: string; now: string; before: string; title: string }> = {
  days3: { tab: '3 ngày', now: '3 ngày gần nhất', before: '3 ngày trước đó', title: '3 ngày gần nhất so với 3 ngày trước đó' },
  days7: { tab: '7 ngày', now: '7 ngày gần nhất', before: '7 ngày trước đó', title: '7 ngày gần nhất so với 7 ngày trước đó' },
  month: { tab: 'Tháng', now: 'Tháng này', before: 'Tháng trước', title: 'Tháng này so với cùng kỳ tháng trước' },
  quarter: { tab: 'Quý', now: 'Quý này', before: 'Quý trước', title: 'Quý này so với cùng kỳ quý trước' },
  year: { tab: 'Năm', now: 'Năm nay', before: 'Năm trước', title: 'Năm nay so với cùng kỳ năm trước' },
};
/** Below this share of matching days a percentage says more about missing pages than about sales. A guess, for the client to decide. */
const ENOUGH = 0.5;

/** "20–22/12", "28/11–04/12", "01/01–22/12/2025" when it is not the year of `year`. */
export function range(from: string, to: string, year: string): string {
  const [a, b] = [dayjs(from), dayjs(to)];
  const end = b.format(to.slice(0, 4) === year ? 'DD/MM' : 'DD/MM/YYYY');
  if (from === to) return end;
  return `${a.format(from.slice(0, 7) === to.slice(0, 7) ? 'DD' : from.slice(0, 4) === to.slice(0, 4) ? 'DD/MM' : 'DD/MM/YYYY')}–${end}`;
}

/** All five periods, for the branches in `keep` (all without it). */
export function compareLines(periods: Period[], keep?: Set<string>): CompareLine[] {
  return periods.map((p) => {
    const mine = p.branches.filter((b) => !keep || keep.has(b.code));
    const sum = (k: 'total' | 'days' | 'now' | 'before' | 'matched') => mine.reduce((a, b) => a + b[k], 0);
    const [days, matched, before] = [sum('days'), sum('matched'), sum('before')];
    const enough = days > 0 && matched >= days * ENOUGH && before > 0;
    const year = p.to.slice(0, 4);
    return {
      key: p.key,
      name: PERIOD_NAME[p.key].now,
      dates: range(p.from, p.to, year),
      datesBefore: range(p.beforeFrom, p.beforeTo, year),
      now: days ? (enough ? sum('now') : sum('total')) : null,
      before: enough ? before : null,
      change: enough ? sum('now') / before - 1 : null,
      days,
      matched,
    };
  });
}

/** The difference in words: "tháng này ít hơn 100,4 tr". */
export function gapWords(now: number, before: number, words = { these: 'tháng này', both: 'hai tháng' }): string {
  const gap = now - before;
  if (Math.abs(gap) < 50_000) return `${words.both} bằng nhau`; // less than 0,1 tr
  return `${words.these} ${gap > 0 ? 'nhiều hơn' : 'ít hơn'} ${money(Math.abs(gap))}`;
}

/** The columns of one period, for the same branches as the totals. */
export const compareBars = (p: Period, keep?: Set<string>) =>
  p.bars.map((bar, i) => {
    const mine = p.branches.filter((b) => !keep || keep.has(b.code));
    return { ...bar, now: mine.reduce((a, b) => a + b.bars[i][0], 0), before: mine.reduce((a, b) => a + b.bars[i][1], 0) };
  });

/** Up and down the most, only branches with enough days on both sides. */
export function movers(p: Period, keep: Set<string>, limit: number) {
  const all = [...keep]
    .map((code) => ({ code, change: compareLines([p], new Set([code]))[0].change }))
    .filter((m): m is { code: string; change: number } => m.change !== null)
    .sort((a, b) => b.change - a.change);
  const shown = (m: { change: number }) => Math.round(m.change * 1000);
  return { up: all.filter((m) => shown(m) > 0).slice(0, limit), down: all.filter((m) => shown(m) < 0).slice(-limit).reverse() };
}

/** Asked again for another day; the old numbers stay until the new ones are there. */
export function useCompare(date: string | null) {
  const [state, setState] = useState<{ date: string; periods: Period[] | null; err: string | null } | null>(null);
  useEffect(() => {
    if (!date) return;
    let stale = false;
    api<Period[]>(`/sales/compare?date=${date}`)
      .then((periods) => !stale && setState({ date, periods, err: null }))
      .catch((e: Error) => !stale && setState({ date, periods: null, err: e.message }));
    return () => {
      stale = true;
    };
  }, [date]);
  return { periods: state?.periods ?? null, err: state?.err ?? null, loading: state?.date !== date };
}
