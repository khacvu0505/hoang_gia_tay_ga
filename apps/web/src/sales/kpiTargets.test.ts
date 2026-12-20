import { beforeEach, describe, expect, it } from 'vitest';
import {
  approvalReminder,
  APPROVED_KEY,
  approveMonth,
  KPI_KEY,
  monthTargets,
  parseApprovals,
  parseStore,
  prevMonth,
  resetMonth,
  scaleTargets,
  setMonth,
  setTarget,
  targetFor,
} from './kpiTargets';
import { branchMonth, brandOf, defaultTarget, sampleDays, type SalesBranch } from './sampleSales';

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

describe('KPI targets store', () => {
  beforeEach(() => mem.clear());

  it('bad or odd JSON → empty; bad values dropped', () => {
    expect(parseStore('not json')).toEqual({});
    expect(parseStore('[1,2]')).toEqual({});
    expect(parseStore(JSON.stringify({ '2026-12': { CN01: 5, CN02: -1, CN03: 'x' }, nope: { CN01: 1 } }))).toEqual({ '2026-12': { CN01: 5 } });
    expect(parseApprovals(JSON.stringify({ '2027-01': '2026-12-20T07:00:00Z', '2027-02': 'x', bad: '2026-12-20' }))).toEqual({
      '2027-01': '2026-12-20T07:00:00Z',
    });
  });

  it('set, ignore ≤ 0, remove, reset month', () => {
    setTarget('2026-12', 'CN10', 250_000_000.4);
    setTarget('2026-12', 'CN11', 0);
    expect(stored()).toEqual({ '2026-12': { CN10: 250_000_000 } });
    setTarget('2026-12', 'CN10', null);
    expect(stored()).toEqual({}); // empty month is dropped
    setTarget('2026-12', 'CN10', 1);
    resetMonth('2026-12');
    expect(stored()).toEqual({});
  });

  it('approve and open again', () => {
    approveMonth('2027-01', true);
    expect(Object.keys(parseApprovals(mem.get(APPROVED_KEY)!))).toEqual(['2027-01']);
    approveMonth('2027-01', false);
    expect(parseApprovals(mem.get(APPROVED_KEY)!)).toEqual({});
  });
});

describe('carry-over', () => {
  it('first month = suggestion; later months carry the month before, scaled by days', () => {
    const store = { '2026-12': { CN10: 200_000_000 } };
    expect(targetFor(store, 'CN10', '2026-12', '2026-12')).toEqual({ value: 200_000_000, source: 'set' });
    expect(targetFor(store, 'CN11', '2026-12', '2026-12')).toEqual({ value: defaultTarget('CN11', '2026-12'), source: 'default' });
    expect(targetFor(store, 'CN10', '2027-01', '2026-12')).toEqual({ value: 200_000_000, source: 'carried' }); // 31 → 31 days
    expect(targetFor(store, 'CN10', '2027-02', '2026-12').value).toBe(181_000_000); // 200 × 28/31 = 180,6 → 181 tr
    // A set month in between wins for the months after it.
    expect(targetFor({ ...store, '2027-01': { CN10: 310_000_000 } }, 'CN10', '2027-02', '2026-12').value).toBe(280_000_000);
    expect(prevMonth('2027-01')).toBe('2026-12');
  });

  it('+/− % stores only what differs from the carried value', () => {
    mem.clear();
    const codes = ['CN10', 'CN11'];
    const fallback = monthTargets({}, codes, '2027-01', '2026-12').values;
    setMonth('2027-01', { ...fallback, CN10: fallback.CN10 + 5_000_000 }, fallback);
    expect(Object.keys(stored()['2027-01'])).toEqual(['CN10']);
    expect(scaleTargets({ A: 280_000_000, B: 1_000_000 }, 5)).toEqual({ A: 294_000_000, B: 1_000_000 });
    expect(scaleTargets({ A: 280_000_000 }, -100)).toEqual({ A: 1_000_000 });
  });
});

describe('branchMonth with targets', () => {
  const branches: SalesBranch[] = ['Nồi Tay Ga · 533 Cách Mạng Tháng Tám', 'Nồi Tay Ga · 140 Lê Văn Sỹ'].map((name, i) => ({
    code: `CN1${i}`,
    name,
    brand: brandOf(name),
  }));
  it('a set target replaces the default for that branch only', () => {
    const days = sampleDays(branches, '2026-12-19');
    const [a, b] = branchMonth(branches, days, '2026-12-19', { CN10: 200_000_000 });
    expect(a.target).toBe(200_000_000);
    expect(a.reached).toBeCloseTo(a.revenueMonth / 200_000_000);
    expect(b.target).toBe(defaultTarget('CN11'));
  });
  it('default follows days in month; December = the 31-day base', () => {
    expect(defaultTarget('CN10', '2026-12')).toBe(defaultTarget('CN10'));
    expect(defaultTarget('CN10', '2027-02')).toBeLessThan(defaultTarget('CN10', '2027-01'));
  });
});

describe('approval reminder', () => {
  it('from day 20, until next month is approved', () => {
    expect(approvalReminder('2026-12-19', {})).toBeNull();
    expect(approvalReminder('2026-12-20', {})).toEqual({ month: '2027-01', daysLeft: 11 });
    expect(approvalReminder('2026-12-31', { '2027-01': '2026-12-30T00:00:00Z' })).toBeNull();
  });
});
