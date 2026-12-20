// SKETCH storage for monthly KPI targets: kept in this browser only (localStorage), no DB.
//   targets:   { "2026-12": { "CN10": 250000000 } }   only branches someone changed
//   approvals: { "2027-01": "2026-12-20T14:05:00.000Z" } months someone approved ("Chốt")
// A branch with no target for a month carries last month's target over (scaled by days); the first month falls back
// to the made-up suggestion. The real version stores both in the DB.
import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { defaultTarget, SALES_FIRST_MONTH } from './sampleSales';

export const KPI_KEY = 'hg.sketch.kpiTargets.v1';
export const APPROVED_KEY = 'hg.sketch.kpiApproved.v1';
const EVENT = 'hg-kpi-targets';
const TR = 1_000_000;
const MONTH = /^\d{4}-\d{2}$/;
type Store = Record<string, Record<string, number>>;
export type Approvals = Record<string, string>;
export type TargetSource = 'set' | 'carried' | 'default';

/** Reads the targets; anything that is not { month: { code: positive number } } is dropped. */
export function parseStore(raw: string | null): Store {
  try {
    const v: unknown = JSON.parse(raw ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: Store = {};
    for (const [month, byCode] of Object.entries(v)) {
      if (!MONTH.test(month) || !byCode || typeof byCode !== 'object') continue;
      for (const [code, n] of Object.entries(byCode as Record<string, unknown>)) {
        if (typeof n === 'number' && Number.isFinite(n) && n > 0) (out[month] ??= {})[code] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Reads the approvals; keeps { month: valid date string } only. */
export function parseApprovals(raw: string | null): Approvals {
  try {
    const v: unknown = JSON.parse(raw ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(
      Object.entries(v).filter(([m, t]) => MONTH.test(m) && typeof t === 'string' && dayjs(t).isValid()),
    ) as Approvals;
  } catch {
    return {};
  }
}

const read = () => parseStore(localStorage.getItem(KPI_KEY));
const readApprovals = () => parseApprovals(localStorage.getItem(APPROVED_KEY));
function save(key: string, v: unknown) {
  localStorage.setItem(key, JSON.stringify(v));
  window.dispatchEvent(new Event(EVENT));
}

export const prevMonth = (month: string) => dayjs(`${month}-01`).subtract(1, 'month').format('YYYY-MM');
const daysIn = (month: string) => dayjs(`${month}-01`).daysInMonth();

/**
 * The target in use for one branch and month, and where it comes from: set for that month, carried over from the
 * month before (× days ÷ days of last month, rounded to 1 tr), or the suggestion at/before `firstMonth`.
 */
export function targetFor(store: Store, code: string, month: string, firstMonth: string): { value: number; source: TargetSource } {
  const set = store[month]?.[code];
  if (set !== undefined) return { value: set, source: 'set' };
  if (month <= firstMonth) return { value: defaultTarget(code, month), source: 'default' };
  const prev = prevMonth(month);
  const before = targetFor(store, code, prev, firstMonth).value;
  return { value: Math.max(TR, Math.round((before * daysIn(month)) / daysIn(prev) / TR) * TR), source: 'carried' };
}

/** Every branch of a month: value and source. */
export function monthTargets(store: Store, codes: string[], month: string, firstMonth: string) {
  const values: Record<string, number> = {};
  const sources: Record<string, TargetSource> = {};
  for (const c of codes) {
    const t = targetFor(store, c, month, firstMonth);
    values[c] = t.value;
    sources[c] = t.source;
  }
  return { values, sources };
}

/** Sets one branch's target for a month; `null` removes it (back to carry-over / suggestion). Values ≤ 0 are ignored. */
export function setTarget(month: string, code: string, vnd: number | null) {
  const s = read();
  if (vnd === null) {
    if (s[month]) delete s[month][code];
  } else if (Number.isFinite(vnd) && vnd > 0) {
    (s[month] ??= {})[code] = Math.round(vnd);
  } else return;
  save(KPI_KEY, s);
}

/**
 * Sets every branch of a month at once (+/− %). Values equal to what the branch would use anyway (`fallback`) are not
 * stored, so "N đã sửa" stays honest.
 */
export function setMonth(month: string, values: Record<string, number>, fallback: Record<string, number>) {
  const s = read();
  const kept: Record<string, number> = {};
  for (const [code, v] of Object.entries(values)) {
    if (Number.isFinite(v) && v > 0 && Math.round(v) !== fallback[code]) kept[code] = Math.round(v);
  }
  if (Object.keys(kept).length) s[month] = kept;
  else delete s[month];
  save(KPI_KEY, s);
}

export function resetMonth(month: string) {
  const s = read();
  delete s[month];
  save(KPI_KEY, s);
}

/** Approve ("Chốt") a month, or open it again (`false`). */
export function approveMonth(month: string, on: boolean) {
  const a = readApprovals();
  if (on) a[month] = new Date().toISOString();
  else delete a[month];
  save(APPROVED_KEY, a);
}

/** Every target × (1 + pct/100), rounded to 1 tr, never below 1 tr. */
export const scaleTargets = (t: Record<string, number>, pct: number) =>
  Object.fromEntries(Object.entries(t).map(([c, v]) => [c, Math.max(TR, Math.round((v * (1 + pct / 100)) / TR) * TR)]));

/** All targets and approvals, kept in step across pages and tabs. */
export function useKpiStore(): { store: Store; approvals: Approvals } {
  const [state, setState] = useState(() => ({ store: read(), approvals: readApprovals() }));
  useEffect(() => {
    const update = () => setState({ store: read(), approvals: readApprovals() });
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update); // other tabs
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return state;
}

/** From this day of the month, Tổng quan reminds that next month's targets are not approved yet. */
export const REMIND_FROM_DAY = 20;

/** "Tháng 01/2027 chưa chốt chỉ tiêu KPI (còn 11 ngày)" — or null when it is too early or next month is approved. */
export function approvalReminder(today: string, approvals: Approvals): { month: string; daysLeft: number } | null {
  const d = dayjs(today);
  if (d.date() < REMIND_FROM_DAY) return null;
  const month = d.add(1, 'month').format('YYYY-MM');
  return approvals[month] ? null : { month, daysLeft: d.daysInMonth() - d.date() };
}

/** Targets in use for the data month (Kinh doanh, Tổng quan) and whether that month is approved. */
export function useDataMonthTargets(branches: { code: string }[] | null, lastDate: string | null) {
  const { store, approvals } = useKpiStore();
  const month = lastDate ? lastDate.slice(0, 7) : null;
  const targets = useMemo(
    () => (branches && month ? monthTargets(store, branches.map((b) => b.code), month, SALES_FIRST_MONTH).values : {}),
    [store, branches, month],
  );
  return { targets, approved: month ? Boolean(approvals[month]) : false };
}
