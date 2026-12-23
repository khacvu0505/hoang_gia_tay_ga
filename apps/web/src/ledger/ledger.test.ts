import { expect, it } from 'vitest';
import { type Bill, type Line, lineReasons, onlyDate, type Page, pageReasons, thousands, totals, waitText } from './ledger';

const line = (id: number, o: Partial<Line> = {}): Line => ({ id, rowNo: id, plate: '10001', phone: '0900000001', bike: null, work: null, isBill: false, cash: 100_000, transfer: null, status: 'draft', reasons: ['page_date'], customerId: null, bill: null, ...o });
const page = (lines: Line[]): Page => ({ id: 1, branch: { code: 'CN01', name: '' }, photoId: 1, date: null, uploadedAt: '', written: { cash: 200_000, transfer: null, income: 200_000, expense: null }, lines, freeBills: [] });

it('thousands, as on the paper', () => expect([thousands(3_600_000), thousands(0), thousands(null)]).toEqual(['3.600', '0', '–']));

it('totals leave out removed lines; an empty written total equals nothing in that column', () => {
  const t = totals(page([line(1), line(2), line(3, { status: 'removed', cash: 999_000 })]));
  expect(t.map((x) => [x.sum, x.same])).toEqual([[200_000, true], [0, true], [200_000, true]]);
  expect(totals(page([line(1)])).map((x) => x.same)).toEqual([false, true, false]);
});

it('reasons of the page are said once, those of a line stay on the line', () => {
  const lines = [line(1), line(2, { reasons: ['page_date', 'no_bill', 'new_reason'] })];
  expect(pageReasons(lines)).toHaveLength(1);
  expect(pageReasons([line(1, { status: 'confirmed' })])).toEqual([]);
  expect(lines.map(lineReasons)).toEqual([[], ['Thiếu ảnh hóa đơn', 'new_reason']]);
});

it('only lines held back by nothing but the day can be picked together', () => {
  const lines = [line(1), line(2, { reasons: ['page_date', 'bad_phone'] }), line(3, { status: 'confirmed' }), line(4, { reasons: ['page_date', 'page_total'] }), line(5, { reasons: [] })];
  expect(onlyDate(lines).map((l) => l.id)).toEqual([1]);
});

it('a difference with the hóa đơn shows what the hóa đơn says', () => {
  const bill: Bill = { id: 1, photoId: 1, serial: '001', date: '2026-12-18', plate: '10002', phone: null, bike: null, customerName: null, total: 3_600_000, notes: null, status: 'draft', reasons: [], items: [] };
  expect(lineReasons(line(1, { bill, reasons: ['bill_amount', 'bill_date', 'bill_plate', 'bill_phone'] }))).toEqual(['Khác số tiền trên hóa đơn (3.600)', 'Khác ngày trên hóa đơn (18/12/2026)', 'Khác biển số trên hóa đơn (10002)', 'Khác số điện thoại trên hóa đơn']);
});

it('a line with nothing wrong of its own says what to check', () => {
  expect([['page_date'], ['page_date', 'page_total'], ['page_total', 'page_twice'], []].map((reasons) => waitText({ reasons }))).toEqual(['Chỉ cần kiểm tra ngày', 'Kiểm tra số tiền: trang cộng không khớp', 'Kiểm tra trang gửi trùng', 'Chờ duyệt']);
});
