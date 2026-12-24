// The page of one branch: the calls, and the numbers of its two tables. Money in đồng.
import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { api } from '../api';
import type { Bill } from '../ledger/ledger';
import type { Bar, Period } from './compare';
import { type BranchDaySales, daysUntil, onlyWaits } from './sales';

/** `whole`: sample data with only a total for the day, so `visits` is not a number of customers. */
export type BranchDay = BranchDaySales & { whole: boolean };
/** `compare`: the month before, then the same month last year. */
export type BranchMonthData = { lastDate: string | null; month: string | null; to: string | null; days: BranchDay[]; before: BranchDay[]; compare: Period[] };
export type MonthRow = { month: string; bar: Bar; total: number | null; days: number; now: number; before: number; matched: number };
export type MonthsData = { all: string[]; months: MonthRow[] };
/** `date`: the day it is shown under. `paperDate`: the day read from the paper, when that is another one. */
export type BranchBill = Bill & { paperDate: string | null; state: 'matched' | 'waiting' | 'loose' };
export type BillsData = { total: number; undated: number; bills: BranchBill[] };

export const BILLS_A_PAGE = 20; // same as the API
export const BILL_STATE: Record<BranchBill['state'], string> = { matched: 'Đã khớp sổ thu', waiting: 'Chờ duyệt', loose: 'Chưa có trong sổ thu' };

const path = (code: string) => `/sales/branch/${encodeURIComponent(code)}`;
export const loadMonth = (code: string, month: string | null) => api<BranchMonthData>(`${path(code)}${month ? `?month=${month}` : ''}`);
export const loadMonths = (code: string) => api<MonthsData>(`${path(code)}/months`);
export const loadBills = (code: string, when: { month: string } | { date: string }, q: string, page: number) =>
  api<BillsData>(`${path(code)}/bills?${new URLSearchParams({ ...when, q: q.slice(0, 50), page: String(page) })}`);
export const loadAllBills = (code: string, month: string) => api<BillsData>(`${path(code)}/bills?month=${month}&all=1`);

/** `#/sales?branch=CN10&month=2026-11`. null = the page of the whole company. */
export function readBranchLink(hash: string): { code: string; month: string | null } | null {
  const q = new URLSearchParams(hash.split('?')[1] ?? '');
  const code = q.get('branch');
  const month = q.get('month');
  return code ? { code, month: month && /^20\d\d-(0[1-9]|1[0-2])$/.test(month) ? month : null } : null;
}
export const branchQuery = (code: string, month?: string | null) => `branch=${encodeURIComponent(code)}${month ? `&month=${month}` : ''}`;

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

/** Every day of the month up to `to`, the newest first, also those without a sổ thu. `before` = the same day number a month earlier. */
export function dayLines(data: Pick<BranchMonthData, 'days' | 'before'>, to: string): DayLine[] {
  const now = new Map(data.days.map((d) => [d.date, d]));
  const old = new Map(data.before.map((d) => [d.date, d]));
  const last = dayjs(to).startOf('month').subtract(1, 'day').format('YYYY-MM');
  return daysUntil(to)
    .map((date): DayLine => {
      const d = now.get(date);
      const revenue = known(d);
      return { date, state: !d ? 'no-book' : revenue === null ? 'waits' : 'ok', revenue, visits: !d || d.whole || revenue === null ? null : d.visits, waiting: d?.waiting ?? 0, before: known(old.get(`${last}${date.slice(7)}`)) };
    })
    .reverse();
}

/** Customers of the month; null as soon as one day only has a total. */
export const visitsOf = (days: BranchDay[]) => (days.length === 0 || days.some((d) => d.whole) ? null : days.reduce((a, d) => a + d.visits, 0));

/** Same share as "So với kỳ trước": under half of the days matched there is no percentage. */
const ENOUGH = 0.5;
export type MonthLine = { month: string; bar: Bar; total: number | null; now: number; before: number | null; change: number | null };
export const monthLines = (rows: MonthRow[]): MonthLine[] =>
  rows.map(({ month, bar, total, days, now, before, matched }) => {
    const enough = days > 0 && matched >= days * ENOUGH && before > 0;
    return { month, bar, total, now: enough ? now : (total ?? 0), before: enough ? before : null, change: enough ? now / before - 1 : null };
  });

export const monthName = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`;
