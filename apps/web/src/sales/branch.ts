// The page of one branch: the calls, and the numbers of its two tables. Money in đồng.
import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { api } from '../api';
import type { Bill } from '../ledger/ledger';
import type { Bar, Period } from './compare';
import { type BranchDaySales, daysUntil, onlyWaits } from './sales';

/** `whole`: sample data with only a total for the day, so `visits` is not a number of customers. */
export type BranchDay = BranchDaySales & { whole: boolean };
/** What a page shows: a month "2026-11", or the days from … to, both included. */
export type Span = string | [from: string, to: string];
/** `month`: null when days were chosen. `before`, `compare[0]`: the month before, or as many days just before. `compare[1]`: the same days last year. `to`: null = no sổ thu yet. */
export type BranchMonthData = { lastDate: string | null; month: string | null; from: string | null; to: string | null; days: BranchDay[]; before: BranchDay[]; compare: Period[] };
export type MonthRow = { month: string; bar: Bar; total: number | null; days: number; now: number; before: number; matched: number };
export type MonthsData = { all: string[]; months: MonthRow[] };
/** `date`: the day it is shown under. `paperDate`: the day read from the paper, when that is another one. */
export type BranchBill = Bill & { paperDate: string | null; state: 'matched' | 'waiting' | 'loose' };
export type BillsData = { total: number; undated: number; bills: BranchBill[] };

export const BILLS_A_PAGE = 20; // same as the API
export const BILL_STATE: Record<BranchBill['state'], string> = { matched: 'Đã khớp sổ thu', waiting: 'Chờ duyệt', loose: 'Chưa có trong sổ thu' };

const path = (code: string) => `/sales/branch/${encodeURIComponent(code)}`;
const spanQuery = (s: Span) => (typeof s === 'string' ? `month=${s}` : `from=${s[0]}&to=${s[1]}`);
export const loadSpan = (code: string, span: Span | null) => api<BranchMonthData>(`${path(code)}${span ? `?${spanQuery(span)}` : ''}`);
export const loadMonths = (code: string) => api<MonthsData>(`${path(code)}/months`);
export const loadBills = (code: string, span: Span, q: string, page: number) =>
  api<BillsData>(`${path(code)}/bills?${spanQuery(span)}&${new URLSearchParams({ q: q.slice(0, 50), page: String(page) })}`);
export const loadAllBills = (code: string, span: Span) => api<BillsData>(`${path(code)}/bills?${spanQuery(span)}&all=1`);

const isDay = (s: string | null): s is string => s !== null && /^20\d\d-\d\d-\d\d$/.test(s) && dayjs(s).format('YYYY-MM-DD') === s;
/** `#/sales?branch=CN10&month=2026-11` or `&from=2026-12-18&to=2026-12-20`. null = the page of the whole company; `span` null = the newest month. */
export function readBranchLink(hash: string): { code: string; span: Span | null } | null {
  const q = new URLSearchParams(hash.split('?')[1] ?? '');
  const code = q.get('branch');
  const month = q.get('month');
  if (!code) return null;
  const [from, to] = [q.get('from'), q.get('to')];
  if (isDay(from) && isDay(to) && from <= to) return { code, span: [from, to] };
  return { code, span: month && /^20\d\d-(0[1-9]|1[0-2])$/.test(month) ? month : null };
}
export const branchQuery = (code: string, span?: Span | null) => `branch=${encodeURIComponent(code)}${span ? `&${spanQuery(span)}` : ''}`;

/** Loads again when `key` changes; the old answer stays until the new one is there. */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<{ key: string; data: T | null; err: string | null } | null>(null);
  useEffect(() => {
    let stale = false;
    load()
      .then((data) => !stale && setState({ key, data, err: null }))
      .catch((e: Error) => !stale && setState({ key, data: null, err: e.message }));
    return () => {
      stale = true;
    };
    // `key` says everything `load` depends on.
  }, [key]);
  return { data: state?.data ?? null, err: state?.err ?? null, loading: state?.key !== key };
}

/** null money = not known: "no-book" there is no sổ thu, "waits" its lines are not approved yet. */
export type DayLine = { date: string; state: 'ok' | 'no-book' | 'waits'; revenue: number | null; visits: number | null; waiting: number; before: number | null };
const known = (d: BranchDay | undefined) => (!d || onlyWaits(d) ? null : d.revenue);

const daysFrom = (from: string, to: string) => Array.from({ length: dayjs(to).diff(from, 'day') + 1 }, (_, i) => dayjs(from).add(i, 'day').format('YYYY-MM-DD'));
/** Every day up to `to`, the newest first, also those without a sổ thu. `before` = the same day number a month earlier; with `from` (chosen days) as many days earlier as were chosen. */
export function dayLines(data: Pick<BranchMonthData, 'days' | 'before'>, to: string, from?: string): DayLine[] {
  const now = new Map(data.days.map((d) => [d.date, d]));
  const old = new Map(data.before.map((d) => [d.date, d]));
  const last = dayjs(to).startOf('month').subtract(1, 'day').format('YYYY-MM');
  const dates = from ? daysFrom(from, to) : daysUntil(to);
  const earlier = (date: string) => (from ? dayjs(date).subtract(dates.length, 'day').format('YYYY-MM-DD') : `${last}${date.slice(7)}`);
  return dates
    .map((date): DayLine => {
      const d = now.get(date);
      const revenue = known(d);
      return { date, state: !d ? 'no-book' : revenue === null ? 'waits' : 'ok', revenue, visits: !d || d.whole || revenue === null ? null : d.visits, waiting: d?.waiting ?? 0, before: known(old.get(earlier(date))) };
    })
    .reverse();
}

const MOST_COLUMNS = 12; // as many as PairBars draws
export type Column = { from: string; to: string; total: number | null; now: number; before: number | null };
/** The chosen days as at most 12 columns, oldest first. Compared like everything else: only days known on both sides, and at least half of them. `total`: null = no day known. */
export function columnsOf(lines: DayLine[]): Column[] {
  const days = [...lines].reverse();
  const size = Math.ceil(days.length / MOST_COLUMNS);
  return Array.from({ length: Math.ceil(days.length / size) }, (_, i) => {
    const mine = days.slice(i * size, (i + 1) * size);
    const there = mine.filter((d) => d.revenue !== null);
    const both = there.filter((d) => d.before !== null);
    const sum = (list: DayLine[], k: 'revenue' | 'before') => list.reduce((a, d) => a + d[k]!, 0);
    const before = sum(both, 'before');
    const enough = there.length > 0 && both.length >= there.length * ENOUGH && before > 0;
    return { from: mine[0].date, to: mine.at(-1)!.date, total: there.length ? sum(there, 'revenue') : null, now: sum(enough ? both : there, 'revenue'), before: enough ? before : null };
  });
}

/** Customers of these days; null as soon as one day only has a total. */
export const visitsOf = (days: BranchDay[]) => (days.length === 0 || days.some((d) => d.whole) ? null : days.reduce((a, d) => a + d.visits, 0));

/** Same share as "So với kỳ trước": under half of the days matched there is no percentage. */
const ENOUGH = 0.5;
export type MonthLine = { month: string; bar: Bar; total: number | null; now: number; before: number | null; change: number | null };
export const monthLines = (rows: MonthRow[]): MonthLine[] =>
  rows.map(({ month, bar, total, days, now, before, matched }) => {
    const enough = days > 0 && matched >= days * ENOUGH && before > 0;
    return { month, bar, total, now: enough ? now : (total ?? 0), before: enough ? before : null, change: enough ? now / before - 1 : null };
  });

/** "tháng 12/2026", "ngày 20/12/2026", "từ 18/12/2026 đến 20/12/2026". */
export function spanName(span: Span): string {
  if (typeof span === 'string') return `tháng ${monthName(span)}`;
  const [a, b] = span.map((d) => d.split('-').reverse().join('/'));
  return a === b ? `ngày ${a}` : `từ ${a} đến ${b}`;
}
export const monthName = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`;
