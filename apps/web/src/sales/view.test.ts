import { describe, expect, it } from 'vitest';
import { branchMonth, brandOf, type BranchDaySales, type SalesBranch } from './sales';
import { knownRevenue, monthView } from './view';

const shops: SalesBranch[] = ['Nồi Tay Ga · A', 'Nồi Tay Ga · B'].map((name, i) => ({ code: `CN0${i + 1}`, name, brand: brandOf(name) }));
const row = (code: string, date: string, revenue: number, o: Partial<BranchDaySales> = {}): BranchDaySales => ({ code, date, revenue, visits: 2, waiting: 0, drafts: 0, sample: false, ...o });
const view = (rows: BranchDaySales[], date: string, target = 100) => monthView(branchMonth(shops, rows.filter((r) => r.date >= '2026-12-01'), date, { CN01: target, CN02: target }), rows, date);

describe('the month on Kinh doanh', () => {
  const rows = [row('CN01', '2026-11-26', 10), row('CN02', '2026-11-26', 50), row('CN01', '2026-12-01', 20), row('CN02', '2026-12-01', 0, { visits: 0, waiting: 9, drafts: 1 }), row('CN01', '2026-12-03', 30)];
  it('a day nobody knows is a gap, not 0; money that only waits is not known', () => {
    const v = view(rows, '2026-12-03');
    expect(v.perDay).toEqual([20, null, 30]);
    expect(v.visits).toEqual([2, null, 2]);
    expect(knownRevenue(rows)('CN02', '2026-12-01')).toBeNull();
    expect(v.average).toBe(25); // over the two days with a sổ thu
    expect([v.lack, v.left, v.need]).toEqual([150, 28, 150 / 28]);
  });
  it('against last week only over the branches known on both days', () => {
    const v = view(rows, '2026-12-03');
    expect(v.lastWeek).toEqual({ before: 10, change: 2 }); // CN02 has no 03/12, so its 50 of 26/11 is left out
  });
  it('a branch whose lines all wait is waiting, not missing; also when no amount could be read', () => {
    const v = view([row('CN02', '2026-12-03', 0, { visits: 0, waiting: 0, drafts: 2 })], '2026-12-03');
    expect([v.noBook.map((s) => s.code), v.waits.map((s) => s.code)]).toEqual([['CN01'], ['CN02']]);
    expect([v.perDay.at(-1), v.gapsOn('2026-12-03')]).toEqual([null, { noBook: 1, waits: 1 }]);
    const full = view([row('CN01', '2026-12-03', 5), row('CN02', '2026-12-03', 0, { visits: 0 })], '2026-12-03'); // CN02: nobody came
    expect([full.noBook, full.waits]).toEqual([[], []]);
  });
  it('on the last day no day is left to ask for', () => expect(view(rows, '2026-12-31').need).toBeNull());
});
