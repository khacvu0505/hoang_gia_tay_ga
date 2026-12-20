// SKETCH storage for KPI targets: kept in this browser only (localStorage), no DB. The real version stores all three in the DB.
//   targets:   { "2026-12": { "CN10": 250000000 } }        only branches someone changed for that month ("Đã sửa")
//   defaults:  { values: { "CN10": 280000000 }, updatedAt }  "Mức mặc định": one amount per branch for a 31-day month
//   approvals: { "2027-01": { at, frozen: { CN11: … } } }   approved months; `frozen` keeps the default each not-edited
//                                                            branch had when approved, so later default changes do not move it
// A branch with nothing set for a month uses the default × days in month ÷ 31 (no carry-over from the month before).
import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { suggestedTarget } from './sampleSales';

export const KPI_KEY = 'hg.sketch.kpiTargets.v1';
export const DEFAULTS_KEY = 'hg.sketch.kpiDefaults.v1';
export const APPROVED_KEY = 'hg.sketch.kpiApproved.v1';
const EVENT = 'hg-kpi-targets';
const TR = 1_000_000;
const MONTH = /^\d{4}-\d{2}$/;
type Amounts = Record<string, number>;
type Store = Record<string, Amounts>;
export type Approval = { at: string; frozen: Amounts };
export type Approvals = Record<string, Approval>;
export type Defaults = { values: Amounts; updatedAt: string | null };
export type KpiState = { store: Store; defaults: Defaults; approvals: Approvals };
export type TargetSource = 'set' | 'default';

const isAmount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const amounts = (v: unknown): Amounts =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, n]) => isAmount(n))) : {};
const json = (raw: string | null): unknown => {
  try {
    return JSON.parse(raw ?? '{}');
  } catch {
    return {};
  }
};
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Reads the targets; anything that is not { month: { code: positive number } } is dropped. */
export function parseStore(raw: string | null): Store {
  const v = json(raw);
  if (!isObject(v)) return {};
  const out: Store = {};
  for (const [month, byCode] of Object.entries(v)) {
    const a = MONTH.test(month) ? amounts(byCode) : {};
    if (Object.keys(a).length) out[month] = a;
  }
  return out;
}

export function parseDefaults(raw: string | null): Defaults {
  const v = json(raw);
  if (!isObject(v)) return { values: {}, updatedAt: null };
  const at = typeof v.updatedAt === 'string' && dayjs(v.updatedAt).isValid() ? v.updatedAt : null;
  return { values: amounts(v.values), updatedAt: at };
}

/** Reads the approvals. The old format (a plain date per month) still loads, with nothing frozen. */
export function parseApprovals(raw: string | null): Approvals {
  const v = json(raw);
  if (!isObject(v)) return {};
  const out: Approvals = {};
  for (const [m, a] of Object.entries(v)) {
    if (!MONTH.test(m)) continue;
    if (typeof a === 'string' && dayjs(a).isValid()) out[m] = { at: a, frozen: {} };
    else if (isObject(a) && typeof a.at === 'string' && dayjs(a.at).isValid()) out[m] = { at: a.at, frozen: amounts(a.frozen) };
  }
  return out;
}

const read = () => parseStore(localStorage.getItem(KPI_KEY));
const readDefaults = () => parseDefaults(localStorage.getItem(DEFAULTS_KEY));
const readApprovals = () => parseApprovals(localStorage.getItem(APPROVED_KEY));
const readAll = (): KpiState => ({ store: read(), defaults: readDefaults(), approvals: readApprovals() });
function save(key: string, v: unknown) {
  localStorage.setItem(key, JSON.stringify(v));
  window.dispatchEvent(new Event(EVENT));
}

/** A branch's default for a 31-day month: what someone set on "Mức mặc định", else the sample suggestion. */
export const baseDefault = (defaults: Defaults, code: string) => defaults.values[code] ?? suggestedTarget(code);

/** The default for one month: the 31-day amount (set, or the sample suggestion) × days ÷ 31, rounded to 1 tr. */
export function defaultFor(defaults: Defaults, code: string, month: string): number {
  const base = baseDefault(defaults, code);
  const days = dayjs(`${month}-01`).daysInMonth();
  return days === 31 ? base : Math.max(TR, Math.round((base * days) / 31 / TR) * TR);
}

/** The target in use for one branch and month: set for that month, else (frozen at approval, or) the default. */
export function targetFor(state: KpiState, code: string, month: string): { value: number; source: TargetSource } {
  const set = state.store[month]?.[code];
  if (set !== undefined) return { value: set, source: 'set' };
  const frozen = state.approvals[month]?.frozen[code];
  return { value: frozen ?? defaultFor(state.defaults, code, month), source: 'default' };
}

/** Every branch of a month: value and source. */
export function monthTargets(state: KpiState, codes: string[], month: string) {
  const values: Amounts = {};
  const sources: Record<string, TargetSource> = {};
  for (const c of codes) {
    const t = targetFor(state, c, month);
    values[c] = t.value;
    sources[c] = t.source;
  }
  return { values, sources };
}

/** Sets one branch's target for a month; `null` removes it (back to the default). Values ≤ 0 are ignored. */
export function setTarget(month: string, code: string, vnd: number | null) {
  const s = read();
  if (vnd === null) {
    if (s[month]) delete s[month][code];
    if (s[month] && !Object.keys(s[month]).length) delete s[month];
  } else if (isAmount(vnd)) {
    (s[month] ??= {})[code] = Math.round(vnd);
  } else return;
  save(KPI_KEY, s);
}

/**
 * Sets every branch of a month at once (+/− %). Values equal to what the branch would use anyway (`fallback`) are not
 * stored, so "N đã sửa" stays honest.
 */
export function setMonth(month: string, values: Amounts, fallback: Amounts) {
  const s = read();
  const kept: Amounts = {};
  for (const [code, v] of Object.entries(values)) if (isAmount(v) && Math.round(v) !== fallback[code]) kept[code] = Math.round(v);
  if (Object.keys(kept).length) s[month] = kept;
  else delete s[month];
  save(KPI_KEY, s);
}

export function resetMonth(month: string) {
  const s = read();
  delete s[month];
  save(KPI_KEY, s);
}

/** Sets defaults (31-day amounts). `null` → back to the suggestion. Amounts equal to the suggestion are not stored. */
export function setDefaults(values: Record<string, number | null>) {
  const d = readDefaults();
  for (const [code, v] of Object.entries(values)) {
    if (v === null || (isAmount(v) && Math.round(v) === suggestedTarget(code))) delete d.values[code];
    else if (isAmount(v)) d.values[code] = Math.round(v);
  }
  save(DEFAULTS_KEY, { values: d.values, updatedAt: new Date().toISOString() });
}

/** "Đưa về số gợi ý" for every branch. */
export const resetDefaults = () => save(DEFAULTS_KEY, { values: {}, updatedAt: new Date().toISOString() });

/** Approve ("Chốt") a month with the numbers in use for not-edited branches (`frozen`), or open it again (`false`). */
export function approveMonth(month: string, on: boolean, frozen: Amounts = {}) {
  const a = readApprovals();
  if (on) a[month] = { at: new Date().toISOString(), frozen: amounts(frozen) };
  else delete a[month];
  save(APPROVED_KEY, a);
}

/** Every target × (1 + pct/100), rounded to 1 tr, never below 1 tr. */
export const scaleTargets = (t: Amounts, pct: number) =>
  Object.fromEntries(Object.entries(t).map(([c, v]) => [c, Math.max(TR, Math.round((v * (1 + pct / 100)) / TR) * TR)]));

/** Targets, defaults and approvals, kept in step across pages and tabs. */
export function useKpiStore(): KpiState {
  const [state, setState] = useState(readAll);
  useEffect(() => {
    const update = () => setState(readAll());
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
  const state = useKpiStore();
  const month = lastDate ? lastDate.slice(0, 7) : null;
  const targets = useMemo(
    () => (branches && month ? monthTargets(state, branches.map((b) => b.code), month).values : {}),
    [state, branches, month],
  );
  return { targets, approved: month ? Boolean(state.approvals[month]) : false };
}
