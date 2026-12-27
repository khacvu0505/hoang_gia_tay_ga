// Made-up people and amounts.
import { expect, it } from 'vitest';
import { type Attendance, pay, type Rule } from './calc';
import { EMPTY, type Line, type PayRow, paySheets } from './pay';
import { jobOf, scopesOf } from './scope';
import { byBranch, netOf, sumOf } from './sums';

const RULE: Rule = { stdDays: 30, freeOff: 3, factor: 1.5, lateFine: 50_000 };
const NONE = { ...RULE, lateFine: null };
const line = (o: Partial<Line> = {}): Line => ({ ...EMPTY, base: 9_000_000, ...o });
const at = (o: Partial<Attendance> = {}) => ({ off: 0, late: 0, work: 30, partMonth: false, noData: 0, ...o });
const row = (id: number, l: Line | null, a: PayRow['attendance'], rule = RULE, branchId = 1): PayRow => ({ staffId: id, code: `NV${id}`, name: `Người ${id}`, branchId, branch: `CN0${branchId}`, line: l, copiedFrom: null, attendance: a, partMonth: false, pay: l && pay(l, a, rule) });
const adds = (rows: PayRow[]) => { const s = sumOf(rows); return s.earned - s.advance - s.insurance - s.transfer === s.net; };

it('pay less what is taken off is what is left to pay', () => {
  const rows = [row(1, line({ advance: 2_000_000, insurance: 500_000, transfer: 1_000_000 }), at({ late: 1 })), row(2, line({ bonus: 300_000, overtime: 0.5 }), at({ off: 1 }))];
  expect(sumOf(rows)).toEqual({ people: 2, unknown: 0, noFine: 0, total: 18_000_000, earned: 18_100_000, bonus: 300_000, advance: 2_000_000, insurance: 500_000, transfer: 1_000_000, net: 14_600_000, off: 1, overtime: 0.5, late: 1 });
  expect(adds(rows)).toBe(true);
});

it('somebody without attendance is counted, but in no amount: the advance neither', () => {
  const rows = [row(1, line({ advance: 1_000_000 }), at()), row(2, line({ advance: 4_000_000, insurance: 1 }), null), row(3, null, at())];
  expect(sumOf(rows)).toMatchObject({ people: 2, unknown: 1, total: 9_000_000, advance: 1_000_000, insurance: 0, net: 8_000_000 });
  expect(adds(rows)).toBe(true);
  expect(rows.map(netOf)).toEqual([8_000_000, null, null]);
});

it('no fine set yet, a pay below 0, nobody with pay', () => {
  const rows = [row(1, line(), at({ late: 2 }), NONE), row(2, line({ advance: 10_000_000 }), at())];
  expect(sumOf(rows)).toMatchObject({ noFine: 1, net: 8_000_000, earned: 18_000_000 });
  expect(adds(rows)).toBe(true);
  expect(netOf(rows[1])).toBe(-1_000_000);
  expect(sumOf([row(3, null, at())])).toMatchObject({ people: 0, unknown: 0, net: 0 });
});

it('the Excel file ends with the same sums as the page', () => {
  const rows = [row(1, line({ advance: 2_000_000, insurance: 500_000, transfer: 1_000_000 }), at({ late: 1 })), row(2, line({ bonus: 300_000 }), at({ off: 5 }), RULE, 2)];
  const [sheet] = paySheets({ month: '2026-11', rule: RULE, over: true, closed: null, emptyDays: [], rows }, rows, 'tất cả');
  const heads = sheet.rows[3].map((c) => (c as { bold: string }).bold);
  const last = (h: string) => (sheet.rows.at(-1)![heads.indexOf(h)] as { bold: number }).bold;
  const s = sumOf(rows);
  expect([last('THỰC NHẬN'), last('Tạm ứng'), last('BHXH'), last('Lương chuyển khoản'), last('Thu nhập theo công') - last('Phạt đi trễ')]).toEqual([s.net, s.advance, s.insurance, s.transfer, s.earned]);
});

it('halves of days add up without a tail', () => expect(sumOf([0.1, 0.2].map((overtime, i) => row(i, line({ overtime }), at()))).overtime).toBe(0.3));

it('one entry for each branch, people without pay last', () => {
  const list = byBranch([row(1, null, at(), RULE, 2), row(2, line(), at(), RULE, 2), row(3, line(), at())]);
  expect(list.map((b) => [b.code, b.rows.map((r) => r.staffId), b.sums.net])).toEqual([['CN02', [2, 1], 9_000_000], ['CN01', [3], 9_000_000]]);
});

it('whose pay to show: everybody, a brand, a branch', () => {
  const b = (id: number, name: string) => ({ id, code: `CN0${id}`, name });
  const list = scopesOf([b(1, 'Tay Ga Đỏ · 1 Phố A'), b(2, 'Tay Ga Đỏ · 2 Phố B'), b(3, 'Khác · 3 Phố C')]);
  expect(list.map((s) => s.label)).toEqual(['Tất cả chi nhánh', 'Tay Ga Đỏ (2 chi nhánh)', 'CN01 – 1 Phố A', 'CN02 – 2 Phố B', 'CN03 – 3 Phố C']);
  expect(list[1]).toMatchObject({ file: 'tay-ga-do', ids: new Set([1, 2]) });
  expect(scopesOf([b(1, 'Một · 1 Phố A'), b(2, 'Một · 2 Phố B')])).toHaveLength(3); // one brand is the whole company
  expect(scopesOf([])).toHaveLength(1);
  expect([jobOf('CHT'), jobOf('Thợ'), jobOf('')]).toEqual(['Cửa hàng trưởng', 'Thợ', '']);
});
