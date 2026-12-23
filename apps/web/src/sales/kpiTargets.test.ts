import { beforeEach, describe, expect, it } from 'vitest';
import {
  approvalReminder,
  APPROVED_KEY,
  approveMonth,
  DEFAULTS_KEY,
  defaultFor,
  KPI_KEY,
  monthTargets,
  parseApprovals,
  parseDefaults,
  parseStore,
  resetDefaults,
  resetMonth,
  scaleTargets,
  setDefaults,
  setMonth,
  setTarget,
  targetFor,
  type KpiState,
} from './kpiTargets';
import { branchMonth, brandOf, defaultTarget, suggestedTarget, type SalesBranch } from './sales';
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

describe('KPI targets store', () => {
  beforeEach(() => mem.clear());

  it('bad or odd JSON → empty; bad values dropped', () => {
    expect(parseStore('not json')).toEqual({});
    expect(parseStore('[1,2]')).toEqual({});
    expect(parseStore(JSON.stringify({ '2026-12': { CN01: 5, CN02: -1, CN03: 'x' }, nope: { CN01: 1 } }))).toEqual({ '2026-12': { CN01: 5 } });
    // Old format (a plain date) still loads, with nothing frozen; bad entries dropped.
    expect(parseApprovals(JSON.stringify({ '2027-01': '2026-12-20T07:00:00Z', '2027-02': 'x', bad: '2026-12-20' }))).toEqual({
      '2027-01': { at: '2026-12-20T07:00:00Z', frozen: {} },
    });
    expect(parseDefaults('nope')).toEqual({ values: {}, updatedAt: null });
    expect(parseDefaults(JSON.stringify({ values: { CN10: 300, CN11: -1 }, updatedAt: 'x' }))).toEqual({ values: { CN10: 300 }, updatedAt: null });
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

  it('approve (with frozen numbers) and open again', () => {
    approveMonth('2027-01', true, { CN11: 250_000_000 });
    expect(parseApprovals(mem.get(APPROVED_KEY)!)['2027-01'].frozen).toEqual({ CN11: 250_000_000 });
    approveMonth('2027-01', false);
    expect(parseApprovals(mem.get(APPROVED_KEY)!)).toEqual({});
  });
});

const state = (over: Partial<KpiState> = {}): KpiState => ({ store: {}, defaults: { values: {}, updatedAt: null }, approvals: {}, ...over });

describe('defaults (no carry-over)', () => {
  beforeEach(() => mem.clear());

  it('not set → the default of THAT month; a special month does not spill into the next', () => {
    const s = state({ store: { '2027-01': { CN10: 364_000_000 } } }); // Tết +30%
    expect(targetFor(s, 'CN10', '2027-01')).toEqual({ value: 364_000_000, source: 'set' });
    expect(targetFor(s, 'CN10', '2027-02')).toEqual({ value: Math.round((suggestedTarget('CN10') * 28) / 31 / 1e6) * 1e6, source: 'default' });
    expect(targetFor(s, 'CN10', '2026-12').value).toBe(suggestedTarget('CN10'));
  });

  it('a set default is scaled by days (rounded to 1 tr) and used by every unset month', () => {
    const d = { values: { CN10: 310_000_000 }, updatedAt: null };
    expect(defaultFor(d, 'CN10', '2027-01')).toBe(310_000_000);
    expect(defaultFor(d, 'CN10', '2027-02')).toBe(280_000_000); // 310 × 28/31
    expect(defaultFor(d, 'CN10', '2027-04')).toBe(300_000_000); // 310 × 30/31
    expect(targetFor(state({ defaults: d }), 'CN10', '2027-03').value).toBe(310_000_000);
  });

  it('an approved month keeps the numbers it had, even after the default changes', () => {
    const before = state();
    const frozen = monthTargets(before, ['CN10', 'CN11'], '2027-01').values;
    const after = state({ defaults: { values: { CN10: 999_000_000 }, updatedAt: null }, approvals: { '2027-01': { at: 'x', frozen } } });
    expect(targetFor(after, 'CN10', '2027-01').value).toBe(frozen.CN10);
    expect(targetFor(after, 'CN10', '2027-02').value).toBe(defaultFor(after.defaults, 'CN10', '2027-02')); // not approved → follows
  });

  it('setDefaults stores only what differs from the suggestion; reset clears all', () => {
    setDefaults({ CN10: 300_000_000, CN11: suggestedTarget('CN11') });
    expect(parseDefaults(mem.get(DEFAULTS_KEY)!).values).toEqual({ CN10: 300_000_000 });
    expect(parseDefaults(mem.get(DEFAULTS_KEY)!).updatedAt).not.toBeNull();
    setDefaults({ CN10: null });
    expect(parseDefaults(mem.get(DEFAULTS_KEY)!).values).toEqual({});
    setDefaults({ CN12: 5_000_000 });
    resetDefaults();
    expect(parseDefaults(mem.get(DEFAULTS_KEY)!).values).toEqual({});
  });

  it('+/− % stores only what differs from the default', () => {
    const codes = ['CN10', 'CN11'];
    const fallback = monthTargets(state(), codes, '2027-01').values;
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
    const days = testDays(branches, '2026-12-19');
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
    expect(approvalReminder('2026-12-31', { '2027-01': { at: '2026-12-30T00:00:00Z', frozen: {} } })).toBeNull();
  });
});
