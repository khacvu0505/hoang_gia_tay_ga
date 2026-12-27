import { describe, expect, it } from 'vitest';
import { pastOf, splitPast } from './before';
import type { BranchPeriod, Period, PeriodKey } from './compare';

const branch = (o: Partial<BranchPeriod> = {}): BranchPeriod => ({ code: 'CN01', total: 300, days: 3, now: 300, before: 200, matched: 3, bars: [], ...o });
const period = (key: PeriodKey, b = branch()): Period => ({ key, from: '2026-12-20', to: '2026-12-22', beforeFrom: '2026-12-17', beforeTo: '2026-12-19', bars: [], branches: [b] });
const none = branch({ matched: 0, now: 0, before: 0 });
const split = (...p: Period[]) => splitPast(pastOf(p, new Set(['CN01'])));

describe('so với trước đây', () => {
  it('all can be compared: no sentence', () => {
    const { shown, not } = split(period('days3'), period('month'), period('year'));
    expect(shown.map((s) => [s.name, s.than, s.line.change])).toEqual([['3 ngày gần nhất', '3 ngày trước đó', 0.5], ['Tháng này', 'cùng kỳ tháng trước', 0.5], ['Năm nay', 'cùng kỳ năm trước', 0.5]]);
    expect(not).toBeNull();
  });
  it('those that cannot are one sentence', () => {
    expect(split(period('days3'), period('month', none)).not).toBe('Chưa đủ sổ thu để so với tháng trước.');
    expect(split(period('days3'), period('month', none), period('quarter', none), period('year', none))).toMatchObject({ shown: [{ key: 'days3' }], not: 'Chưa đủ sổ thu để so với tháng trước, quý trước và năm trước.' });
  });
  it('nothing at all, another branch, no line', () => {
    expect(split(period('month', none)).shown).toEqual([]);
    expect(splitPast(pastOf([period('month')], new Set(['CN02']))).shown).toEqual([]);
    expect(splitPast([{ key: 'x', name: 'Tháng này', than: '', short: 'cùng tháng năm trước', line: undefined }]).not).toBe('Chưa đủ sổ thu để so với cùng tháng năm trước.');
    expect(splitPast([])).toEqual({ shown: [], not: null });
  });
});
