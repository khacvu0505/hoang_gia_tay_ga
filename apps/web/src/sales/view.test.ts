import { describe, expect, it } from 'vitest';
import { branchMonth, brandOf, type BranchDaySales, type SalesBranch } from './sales';
import { bookGaps, gapsShort, knownRevenue, monthView, story } from './view';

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
    expect(v.weeks.map((w) => [w.date, w.value])).toEqual([['2026-11-05', null], ['2026-11-12', null], ['2026-11-19', null], ['2026-11-26', 60], ['2026-12-03', 30]]);
  });
  it('a branch whose lines all wait is named as waiting, never "Đã đủ sổ thu"; also when no amount could be read', () => {
    const v = view([row('CN02', '2026-12-03', 0, { visits: 0, waiting: 0, drafts: 2 })], '2026-12-03');
    const names = (l: { name: string }[]) => l.map((s) => s.name);
    expect(bookGaps(names(v.noBook), names(v.waits), '2026-12-03')).toEqual(['1 chi nhánh chưa có sổ thu ngày 03/12: A', '1 chi nhánh chờ duyệt sổ thu ngày 03/12: B']);
    expect(gapsShort(v.noBook.length, v.waits.length)).toBe('thiếu 1 sổ thu, 1 chờ duyệt');
    expect([v.perDay.at(-1), v.gapsOn('2026-12-03')]).toEqual([null, { noBook: 1, waits: 1 }]);
    const full = view([row('CN01', '2026-12-03', 5), row('CN02', '2026-12-03', 0, { visits: 0 })], '2026-12-03'); // CN02: nobody came
    expect([bookGaps(names(full.noBook), names(full.waits), '2026-12-03'), gapsShort(0, 0)]).toEqual([[], null]);
    // Word for word as in the Zalo message (morning.spec.ts).
    expect(bookGaps([1, 2, 3, 4, 5, 6, 7].map((n) => `Nồi Tay Ga · Số ${n}`), ['Nồi Tay Ga · Số 8'], '2026-12-23')).toEqual(['7 chi nhánh chưa có sổ thu ngày 23/12: Số 1, Số 2, Số 3, Số 4, Số 5 và 2 chi nhánh khác', '1 chi nhánh chờ duyệt sổ thu ngày 23/12: Số 8']);
  });
  const words = (v: ReturnType<typeof view>, inTime = false) => story(v, 'Tháng 12', inTime).map((p) => p.text).join('');
  it('the conclusion: behind, reached, last day', () => {
    expect(words(view(rows, '2026-12-03', 100_000_000))).toContain('Tháng 12 đang chậm so với KPI, mỗi ngày thu 0 tr. 2 chi nhánh chậm nhiều.');
    expect(words(view(rows, '2026-12-03', 1))).toBe('Tháng 12 đã đạt KPI. 1 chi nhánh chậm nhiều.'); // CN02 sold nothing
    const end = view(rows, '2026-12-31');
    expect(end.need).toBeNull();
    expect(words(end)).toContain('không đạt KPI, ');
  });
});
