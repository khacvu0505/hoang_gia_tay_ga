import { expect, it } from 'vitest';
import { autoShown, autoText, elsewhereText, type Bill, billFix, dong, fullDong, hasTotals, inOrder, type Line, isClear, lineReasons, linesToShow, nextWaiting, notes, type Page, type PageRow, pageReasons, plateText, totals, unprovedText, waitText, newLine } from './ledger';

const line = (id: number, o: Partial<Line> = {}): Line => ({ id, rowNo: id, plate: '10001', phone: '0900000001', bike: null, work: null, isBill: false, cash: 100_000, transfer: null, status: 'draft', reasons: ['page_date'], customerId: null, bill: null, ...o });
const page = (lines: Line[]): Page => ({ id: 1, branch: { code: 'CN01', name: '' }, photoId: 1, byHand: false, twin: null, sentBefore: null, elsewhere: [], date: null, uploadedAt: '', written: { cash: 200_000, transfer: null, income: 200_000, expense: null }, lines, freeBills: [] });

it('money in full đồng', () => expect([dong(3_229_000), dong(0), dong(null)]).toEqual(['3.229.000', '0', '–']));
it('typed as on the paper or in full, it is the same amount', () => {
  expect([3229, 3_229_000, 30, 30_000, 5000, 11_299, 0, null].map(fullDong)).toEqual([3_229_000, 3_229_000, 30_000, 30_000, 5_000_000, 11_299_000, 0, null]);
});

it('only Tổng thu written: the empty totals are not a difference, and the old warning goes', () => {
  const p = { ...page([line(1, { reasons: ['page_total', 'no_phone'] })]), written: { cash: null, transfer: null, income: 100_000, expense: null } };
  expect([totals(p).map((t) => t.same), linesToShow(p)[0].reasons]).toEqual([[true, true, true], ['no_phone']]);
  const off = { ...p, written: { ...p.written, income: 90_000 } };
  expect([totals(off).map((t) => t.same), linesToShow(off)[0].reasons]).toEqual([[true, true, false], ['page_total', 'no_phone']]);
});
it('totals leave out removed lines; an empty written total says nothing', () => {
  const t = totals(page([line(1), line(2), line(3, { status: 'removed', cash: 999_000 })]));
  expect(t.map((x) => [x.sum, x.same])).toEqual([[200_000, true], [0, true], [200_000, true]]);
  expect(totals(page([line(1)])).map((x) => x.same)).toEqual([false, true, false]);
});

it('reasons of the page are said once, those of a line stay on the line', () => {
  const lines = [line(1), line(2, { reasons: ['page_date', 'no_bill', 'new_reason'] })];
  expect(pageReasons(lines)).toHaveLength(1);
  expect(pageReasons([line(1, { status: 'confirmed' })])).toEqual([]);
  const twice = [line(1, { reasons: ['page_twice'] })];
  expect(pageReasons(twice)[0]).toContain('giống một trang đã gửi trước.');
  expect(pageReasons(twice, 'ngày 22/12/2026, gửi lúc 21:05 22/12/2026')[0]).toContain('giống trang ngày 22/12/2026, gửi lúc 21:05 22/12/2026. Nếu đúng');
  expect(lines.map(lineReasons)).toEqual([[], ['Thiếu ảnh hóa đơn', 'new_reason']]);
});

it('approved together: only lines whose money is not in doubt (day of the page, missing hóa đơn photo, no phone)', () => {
  const lines = [line(1), line(2, { reasons: ['page_date', 'bad_phone'] }), line(3, { status: 'confirmed' }), line(4, { reasons: ['page_date', 'page_total'] }), line(5, { reasons: [] }), line(6, { reasons: ['no_bill'] }), line(7, { reasons: ['page_twice'] }), line(8, { reasons: ['no_bill', 'no_amount'] }), line(9, { phone: null, reasons: ['no_phone'] }), line(10, { phone: null, reasons: ['no_phone', 'bill_phone'] })];
  expect(lines.filter(isClear).map((l) => l.id)).toEqual([1, 6, 9]);
});

it('lines that need a look come first, settled ones last', () => {
  const lines = [line(1, { status: 'confirmed', reasons: [] }), line(2), line(3, { reasons: ['no_plate'] }), line(4, { status: 'removed' }), line(5, { reasons: [] })];
  expect(linesToShow(page(lines)).map((l) => l.id)).toEqual([3, 5, 2, 1, 4]);
});

it('a wrong total holds every line back until the page adds up', () => {
  const wrong = [line(1, { reasons: ['page_total'] }), line(2, { reasons: ['page_total', 'no_bill'], cash: 90_000 })];
  expect(linesToShow(page(wrong)).filter(isClear)).toEqual([]);
  const fixed = [line(1, { status: 'confirmed', reasons: [] }), line(2, { reasons: ['page_total', 'no_bill'] })];
  expect(linesToShow(page(fixed)).filter(isClear).map((l) => l.id)).toEqual([2]);
  expect(pageReasons(linesToShow(page(fixed)))).toEqual([]);
});

it('no total on the paper is normal: nothing is said about it and the lines can be approved together', () => {
  const p = { ...page([line(1, { reasons: ['page_total', 'no_phone'] })]), written: { cash: null, transfer: null, income: null, expense: null } };
  const [l] = linesToShow(p);
  expect([hasTotals(p), hasTotals(page([])), l.reasons, isClear(l)]).toEqual([false, true, ['no_total', 'no_phone'], true]);
  expect(pageReasons([l])).toEqual([]);
  expect(notes(l)).toEqual({ look: ['Chờ duyệt'], know: [] }); // a missing phone is not said
  // Nothing else to say: still offered for approval, and a real doubt still shows.
  const only = linesToShow({ ...p, lines: [line(1, { reasons: ['page_total'] })] })[0];
  expect([isClear(only), notes(only)]).toEqual([true, { look: ['Chờ duyệt'], know: [] }]);
  const doubt = linesToShow({ ...p, lines: [line(1, { reasons: ['page_total', 'bill_amount'] })] })[0];
  expect([isClear(doubt), notes(doubt).look]).toEqual([false, ['Khác số tiền trên hóa đơn']]);
});

it('what to look at and what is only good to know are told apart', () => {
  expect(notes(line(1, { reasons: ['no_phone', 'bill_date'] }))).toEqual({ look: ['Khác ngày trên hóa đơn'], know: [] });
  expect(notes(line(1, { reasons: ['no_phone', 'page_date'] }))).toEqual({ look: ['Chỉ cần kiểm tra ngày'], know: [] });
  expect(notes(line(1, { reasons: ['no_bill', 'page_date'] }))).toEqual({ look: [], know: ['Thiếu ảnh hóa đơn'] });
  expect(notes(line(1))).toEqual({ look: ['Chỉ cần kiểm tra ngày'], know: [] });
  expect(notes(line(1, { reasons: [] }))).toEqual({ look: ['Chờ duyệt'], know: [] });
});

it('a difference with the hóa đơn shows what the hóa đơn says', () => {
  const bill: Bill = { id: 1, photoId: 1, serial: '001', date: '2026-12-18', plate: '10002', phone: null, bike: null, customerName: null, total: 3_600_000, notes: null, status: 'draft', reasons: [], items: [] };
  expect(lineReasons(line(1, { bill, reasons: ['bill_amount', 'bill_date', 'bill_plate', 'bill_phone'] }))).toEqual(['Khác số tiền trên hóa đơn (3.600.000)', 'Khác ngày trên hóa đơn (18/12/2026)', 'Khác biển số trên hóa đơn (10002)', 'Khác số điện thoại trên hóa đơn']);
});


it('what the software corrected by itself is said in words', () => {
  expect(autoText({ on: 'bill', what: 'plate', from: '10007', to: '10001' })).toBe('Đã tự sửa biển số hóa đơn: 10007 → 10001');
  expect(autoText({ on: 'bill', what: 'date', from: null, to: '2026-12-21' })).toBe('Đã tự điền ngày hóa đơn: 21/12/2026');
  expect(autoText({ on: 'line', what: 'phone', from: null, to: '0900000001' })).toContain('Đã tự điền số điện thoại sổ thu: 09');
});

it('day and plate of a hóa đơn are sent only when they were changed', () => {
  const b = { date: '2026-02-24', plate: '123' }; // read wrong, but not touched
  expect(billFix(b, '2026-02-24', '123')).toEqual({});
  expect(billFix(b, '2026-12-21', ' 100.02 ')).toEqual({ date: '2026-12-21', plate: '10002' });
  expect(billFix(b, null, '')).toEqual({ date: null, plate: null });
  expect(billFix(b, '2026-02-24', '12')).toContain('Biển số');
});

it('almost the same phone: says the old number and bike', () => {
  expect(lineReasons(line(1, { reasons: ['other_phone'], near: { phone: '0900000007', bike: 'Vision' } }))).toEqual(['Số điện thoại gần giống số cũ của xe này, hãy so với ảnh (số cũ 0900 000 007, Vision)']);
});

it('a line with nothing wrong of its own says what to check', () => {
  expect([['page_date'], ['page_date', 'page_total'], ['page_total', 'page_twice'], []].map((reasons) => waitText({ reasons }))).toEqual(['Chỉ cần kiểm tra ngày', 'Kiểm tra số tiền: trang cộng không khớp', 'Kiểm tra trang gửi trùng', 'Chờ duyệt']);
});

it('the next line of a page typed by hand comes after the highest number, also when lines were removed', () => {
  expect(newLine([]).rowNo).toBe(1);
  expect(newLine([{ ...newLine([]), rowNo: 4 }, { ...newLine([]), rowNo: 2, status: 'removed' }])).toMatchObject({ rowNo: 5, status: 'draft', cash: null });
});

it('a page sent twice: the lines left out are still on the paper, a new line is approved as usual, a changed one shows the old amount', () => {
  const p = page([line(1, { status: 'removed', reasons: ['already'] }), line(2, { reasons: ['new_line'] })]);
  expect(totals(p).every((t) => t.same)).toBe(true);
  expect(isClear(p.lines[1])).toBe(true);
  const changed = line(3, { reasons: ['changed'], before: { id: 9, amount: 180_000 } });
  expect([isClear(changed), lineReasons(changed)]).toEqual([false, ['Trang gửi trước ghi 180.000']]);
});

it('the list puts work first; the next page is the next one with waiting lines, also inside one branch', () => {
  const row = (id: number, code: string, date: string | null, draft: number, o: Partial<PageRow> = {}): PageRow => ({ id, branch: { code, name: '' }, byHand: false, date, uploadedAt: '', draft, confirmed: 1, draftMoney: 0, confirmedMoney: 0, same: false, ...o });
  const pages = [row(1, 'CN01', '2026-12-20', 0), row(2, 'CN02', null, 0, { byHand: true, confirmed: 0 }), row(3, 'CN01', '2026-12-01', 2), row(4, 'CN02', '2026-12-19', 1), row(5, 'CN02', '2026-12-21', 0), row(6, 'CN01', '2026-12-21', 0)];
  expect(inOrder(pages).map((p) => p.id)).toEqual([4, 3, 2, 6, 5, 1]);
  expect([nextWaiting(pages, 1, null)?.id, nextWaiting(pages, 4, null)?.id, nextWaiting(pages, 1, 'CN01')?.id]).toEqual([4, 3, 3]);
  expect(nextWaiting(pages, 4, 'CN02')).toBeNull(); // the empty page typed by hand is not "waiting lines"
});

it('an unusually big amount needs a look: not approved together with the clear lines', () => {
  const l = line(1, { reasons: ['big_amount'] });
  expect([isClear(l), notes(l).look]).toEqual([false, ['Số tiền lớn bất thường, hãy so với ảnh']]);
});

it('the plate of the sổ thu goes first: said once, with what the hóa đơn was read as', () => {
  const auto = [{ on: 'bill' as const, what: 'plate', from: '10007', to: '10001' }, { on: 'bill' as const, what: 'date', from: null, to: '2026-12-23' }];
  const l = line(1, { plate: '10001', auto, unsurePlate: '10007' });
  expect([plateText(l), autoShown(l).map((a) => a.what), autoShown({ ...l, unsurePlate: null }).length]).toEqual(['Biển số lấy theo sổ thu: 10001. Hóa đơn đọc ra 10007, hãy xem ảnh.', ['date'], 2]);
});

it('no Tổng thu and no hóa đơn: the page says once why its lines wait', () => {
  const l = line(1, { reasons: ['no_total', 'no_phone'], bill: null });
  expect(unprovedText([l, { ...l, id: 2 }, line(3, { status: 'confirmed', reasons: [] })])).toMatch(/^2 dòng chờ duyệt vì trang không ghi Tổng thu và chưa có ảnh hóa đơn/);
  const there = { branch: 'CN21', pageId: 7, date: '2026-12-23', lineIds: [l.id] };
  expect(unprovedText([l], [there])).toBeNull(); // said better: it was sent, but to another branch
  expect(elsewhereText(there)).toMatch(/^Hóa đơn của 1 dòng bị trùng: đã gửi ở CN21, sổ thu ngày 23\/12\/2026/);
  expect(unprovedText([{ ...l, status: 'confirmed' }, line(2, { reasons: ['bill_date'] })])).toBeNull();
});
