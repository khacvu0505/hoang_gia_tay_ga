// KPI targets: one amount per branch and month, kept in this browser only (localStorage), no DB.
//   { "2026-12": { "CN10": 250000000 } }   only what someone typed
// A month without its own number uses the newest month before it; without any, the sample number.
import { useEffect, useMemo, useState } from 'react';
import { suggestedTarget } from './sales';

export const KPI_KEY = 'hg.sketch.kpiTargets.v1';
const EVENT = 'hg-kpi-targets';
const MONTH = /^\d{4}-\d{2}$/;
type Amounts = Record<string, number>;
export type Store = Record<string, Amounts>;

const isAmount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Reads the targets; anything that is not { month: { code: positive number } } is dropped. */
export function parseStore(raw: string | null): Store {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? '{}');
  } catch {
    return {};
  }
  if (!isObject(v)) return {};
  const out: Store = {};
  for (const [month, byCode] of Object.entries(v)) {
    if (!MONTH.test(month) || !isObject(byCode)) continue;
    const kept = Object.entries(byCode).filter((e): e is [string, number] => isAmount(e[1]));
    if (kept.length) out[month] = Object.fromEntries(kept);
  }
  return out;
}

const read = () => parseStore(localStorage.getItem(KPI_KEY));

/** The target of one branch for a month: that month's number, else the newest one before it, else the sample number. */
export function targetFor(store: Store, code: string, month: string): number {
  const from = Object.keys(store)
    .filter((m) => m <= month && store[m][code] !== undefined)
    .sort()
    .at(-1);
  return from ? store[from][code] : suggestedTarget(code);
}

export const monthTargets = (store: Store, codes: string[], month: string): Amounts =>
  Object.fromEntries(codes.map((c) => [c, targetFor(store, c, month)]));

/** Saves one branch's target from this month on (until a later month has its own). Values ≤ 0 are ignored. */
export function setTarget(month: string, code: string, vnd: number) {
  if (!isAmount(vnd)) return;
  const s = read();
  (s[month] ??= {})[code] = Math.round(vnd);
  localStorage.setItem(KPI_KEY, JSON.stringify(s));
  window.dispatchEvent(new Event(EVENT));
}

/** What was typed, kept in step across pages and tabs. */
export function useKpiStore(): Store {
  const [store, setStore] = useState(read);
  useEffect(() => {
    const update = () => setStore(read());
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update); // other tabs
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return store;
}

/** Targets for the month of the newest sales day (Kinh doanh, Tổng quan). */
export function useDataMonthTargets(branches: { code: string }[] | null, lastDate: string | null): Amounts {
  const store = useKpiStore();
  return useMemo(
    () => (branches && lastDate ? monthTargets(store, branches.map((b) => b.code), lastDate.slice(0, 7)) : {}),
    [store, branches, lastDate],
  );
}
