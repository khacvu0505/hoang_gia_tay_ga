import { describe, expect, it } from 'vitest';
import { type BranchPeriod, comparedShare, compareLines, gapWords, type Period, range } from './compare';

const branch = (code: string, o: Partial<BranchPeriod> = {}): BranchPeriod => ({ code, total: 300, days: 3, now: 300, before: 200, matched: 3, bars: [[100, 50], [200, 150]], ...o });
const period = (...branches: BranchPeriod[]): Period => ({ key: 'days3', from: '2026-12-20', to: '2026-12-22', beforeFrom: '2026-12-17', beforeTo: '2026-12-19', bars: [{ from: '2026-12-20', to: '2026-12-20', beforeFrom: '2026-12-17', beforeTo: '2026-12-17' }, { from: '2026-12-21', to: '2026-12-22', beforeFrom: '2026-12-18', beforeTo: '2026-12-19' }], branches });

describe('so với kỳ trước', () => {
  it('the dates, short but never unclear', () => {
    expect(range('2026-12-20', '2026-12-22', '2026')).toBe('20–22/12');
    expect(range('2026-11-28', '2026-12-04', '2026')).toBe('28/11–04/12');
    expect(range('2025-01-01', '2025-12-22', '2026')).toBe('01/01–22/12/2025');
    expect(range('2026-12-31', '2027-01-02', '2027')).toBe('31/12/2026–02/01');
    expect(range('2027-01-01', '2027-01-01', '2027')).toBe('01/01');
  });
  it('adds the branches up, over the matching days only', () => {
    const p = [period(branch('CN01'), branch('CN02', { total: 500, now: 100, before: 200, matched: 2 }))];
    expect(compareLines(p)[0]).toMatchObject({ name: '3 ngày gần nhất', dates: '20–22/12', datesBefore: '17–19/12', now: 400, before: 400, change: 0, days: 6, matched: 5 });
    expect(compareLines(p, new Set(['CN02']))[0]).toMatchObject({ now: 100, before: 200, change: -0.5, matched: 2 });
  });
  it('too few matching days: no percentage, and the whole amount of this period', () => {
    expect(compareLines([period(branch('CN01', { now: 100, before: 50, matched: 1 }))])[0]).toMatchObject({ now: 300, before: null, change: null });
    expect(compareLines([period(branch('CN01', { before: 0 }))])[0]).toMatchObject({ change: null });
    expect(compareLines([period()])[0]).toMatchObject({ now: null, before: null, change: null, days: 0 });
  });
  it('the month before in words', () => {
    expect(gapWords(6_206_050_000, 6_306_490_000)).toBe('tháng này ít hơn 100.440.000\u00a0đ');
    expect(gapWords(300_000_000, 250_000_000)).toBe('tháng này nhiều hơn 50.000.000\u00a0đ');
    expect(gapWords(300_010_000, 300_000_000)).toBe('tháng này nhiều hơn 10.000\u00a0đ');
    expect(gapWords(300_000_000, 300_000_000)).toBe('hai tháng bằng nhau');
  });
});

it('the days that could be compared, as a share: never 100% while a day is missing', () => {
  expect([comparedShare({ matched: 20, days: 23 }), comparedShare({ matched: 499, days: 500 }), comparedShare({ matched: 5, days: 5 })]).toEqual(['86%', '99%', '100%']);
});
