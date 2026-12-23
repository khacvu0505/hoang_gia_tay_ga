import { beforeEach, describe, expect, it } from 'vitest';
import { KPI_KEY, monthTargets, parseStore, setTarget, targetFor } from './kpiTargets';
import { branchMonth, brandOf, suggestedTarget, type SalesBranch } from './sales';
import { testDays } from './testDays';

// Node has no localStorage: a tiny in-memory one, and a window that accepts events.
const mem = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: () => null,
  length: 0,
} as Storage;
globalThis.window ??= new EventTarget() as unknown as Window & typeof globalThis;
const stored = () => parseStore(mem.get(KPI_KEY) ?? null);

describe('KPI targets', () => {
  beforeEach(() => mem.clear());

  it('bad or odd JSON → empty; bad values dropped', () => {
    expect(parseStore(null)).toEqual({});
    expect(parseStore('not json')).toEqual({});
    expect(parseStore('[1,2]')).toEqual({});
    expect(parseStore(JSON.stringify({ '2026-12': { CN01: 5, CN02: -1, CN03: 'x' }, '2027-01': null, nope: { CN01: 1 } }))).toEqual({ '2026-12': { CN01: 5 } });
  });

  it('saves whole đồng, one branch at a time; ignores ≤ 0', () => {
    setTarget('2026-12', 'CN10', 250_000_000.4);
    setTarget('2026-12', 'CN11', 0);
    setTarget('2027-01', 'CN11', 300_000_000);
    expect(stored()).toEqual({ '2026-12': { CN10: 250_000_000 }, '2027-01': { CN11: 300_000_000 } });
  });

  it('nothing typed → the sample number, every month', () => {
    expect(targetFor({}, 'CN10', '2026-12')).toBe(suggestedTarget('CN10'));
    expect(targetFor({}, 'CN10', '2027-02')).toBe(suggestedTarget('CN10'));
  });

  it('a month without a number uses the newest month before it, over a gap and a new year; earlier months do not change', () => {
    const s = { '2027-03': { CN10: 300 }, '2026-12': { CN10: 200, CN11: 50 } };
    expect(['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-09'].map((m) => targetFor(s, 'CN10', m))).toEqual([suggestedTarget('CN10'), 200, 200, 200, 300, 300]);
    expect(monthTargets(s, ['CN10', 'CN11'], '2027-04')).toEqual({ CN10: 300, CN11: 50 }); // each branch on its own
  });
});

describe('branchMonth with targets', () => {
  const branches: SalesBranch[] = ['Nồi Tay Ga · 533 Cách Mạng Tháng Tám', 'Nồi Tay Ga · 140 Lê Văn Sỹ'].map((name, i) => ({
    code: `CN1${i}`,
    name,
    brand: brandOf(name),
  }));
  it('a set target replaces the sample number for that branch only', () => {
    const [a, b] = branchMonth(branches, testDays(branches, '2026-12-19'), '2026-12-19', { CN10: 200_000_000 });
    expect(a.target).toBe(200_000_000);
    expect(a.reached).toBeCloseTo(a.revenueMonth / 200_000_000);
    expect(b.target).toBe(suggestedTarget('CN11'));
  });
});
