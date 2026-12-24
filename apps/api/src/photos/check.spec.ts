// Every rule that decides Confirm or Draft. Made-up plates and phones.
import { type Bill, type BillReading, check, dong, type Page, pageBefore, type PageReading } from './check.js';

const DAY = '2026-12-22';
const SENT = new Date('2026-12-22T22:00:00+07:00');
type L = PageReading['lines'][number];
const line = (row: number, o: Partial<L> = {}): L => ({ row, plate: `1000${row}`, phone: `090000000${row}`, bike: 'Vision', service: 'Nhớt máy', is_bill: false, cash: 100 + row, transfer: null, unclear: [], ...o });
/** A page whose totals are right unless told otherwise. */
const page = (lines: L[], o: Partial<PageReading> = {}): PageReading => {
  const [c, t] = [lines.reduce((s, l) => s + (l.cash ?? 0), 0), lines.reduce((s, l) => s + (l.transfer ?? 0), 0)];
  return { date: DAY, lines, written_cash_total: c, written_transfer_total: t || null, written_income_total: c + t, written_expense_total: null, ...o };
};
const sent = (first: PageReading, second: PageReading | null = structuredClone(first), photoId = 1, uploadedAt = SENT): Page => ({ photoId, uploadedAt, first, second });
/** The hóa đơn that belongs to line(row, { is_bill: true }). */
const bill = (row: number, o: Partial<BillReading> = {}, photoId = 100 + row): Bill => ({
  photoId,
  reading: { serial: null, date: DAY, plate: `1000${row}`, phone: `090000000${row}`, bike: null, customer_name: null, items: [{ work: 'Bộ nồi', amount: 100 }, { work: null, amount: row }], written_total: 100 + row, notes: null, unclear: [], ...o },
});
const big = (row: number, o: Partial<L> = {}) => line(row, { is_bill: true, service: 'Bill', ...o });
const why = (r: ReturnType<typeof check>) => r.lines.map((l) => l.reasons);

describe('a page', () => {
  it('that adds up, read twice the same: all Confirm, in đồng', () => {
    const r = check([sent(page([line(1), line(2, { cash: null, transfer: 250 })]))], []);
    expect(why(r)).toEqual([[], []]);
    expect(r.lines.map((l) => [l.cash, l.transfer])).toEqual([[101_000, null], [null, 250_000]]);
  });
  it('typed by hand: goes before an older photo of the same page, also when only one line is typed so far', () => {
    const typed: Page = { ...sent(page([line(2)], { written_income_total: null }), null, 9, new Date('2026-12-24T10:00:00+07:00')), typed: true };
    const r = check([sent(page([line(1), line(2), line(3)])), typed], []);
    expect(r.lines.filter((l) => l.pagePhotoId === 1).map((l) => l.reasons)).toEqual([['new_line'], ['already'], ['new_line']]);
    // Another page of that day has nothing in common with it.
    expect(why(check([sent(page([line(4), line(5)])), typed], [])).slice(1)).toEqual([[], []]);
  });
  it('that does not add up: every line is a Draft', () => {
    for (const o of [{ written_cash_total: 999 }, { written_transfer_total: 5 }, { written_income_total: 999 }, { written_income_total: null }])
      expect(why(check([sent(page([line(1), line(2)], o))], []))).toEqual([['page_total'], ['page_total']]);
  });
  it('with a day that cannot be right', () => {
    for (const date of [null, 'x', '2026-02-31', '2026-12-23', '2026-12-14', '2025-12-22']) expect(why(check([sent(page([line(1)], { date }))], []))).toEqual([['page_date']]);
    for (const date of [DAY, '2026-12-15']) expect(why(check([sent(page([line(1)], { date }))], []))).toEqual([[]]);
  });
  it('sent after midnight still counts for the day on the paper', () => {
    expect(why(check([sent(page([line(1)]), undefined, 1, new Date('2026-12-23T06:00:00+07:00'))], []))).toEqual([[]]);
  });
  it('photographed twice: only the first one sent can count, even when a line is read differently', () => {
    const first = page([line(1), line(2), line(3)]);
    const again = page([line(1), line(2), line(3, { phone: '0911111111' })]);
    const r = check([sent(again, undefined, 2, new Date('2026-12-22T23:00:00+07:00')), sent(first)], []);
    expect(r.lines.map((l) => [l.pagePhotoId, l.reasons.join()])).toEqual([[1, ''], [1, ''], [1, ''], [2, 'already'], [2, 'already'], [2, 'already']]);
    const badTotal = page([line(1), line(2), line(3)], { written_income_total: 7 });
    expect(check([sent(first), sent(badTotal, undefined, 2)], []).lines.slice(3).every((l) => l.reasons.join() === 'already')).toBe(true);
  });
  it('photographed at noon and again in the evening: only what is new or different waits, never counted by itself', () => {
    const noon = page([line(1), line(2)]);
    const evening = page([line(1), line(2, { cash: 999 }), line(3), line(4), line(5)]);
    const r = check([sent(noon), sent(evening, undefined, 2, new Date('2026-12-22T23:00:00+07:00'))], [bill(5, {}, 9)]);
    expect(why(r)).toEqual([[], [], ['already'], ['changed'], ['new_line'], ['new_line'], ['new_line']]);
    expect(r.lines.at(-1)!.billPhotoId).toBe(9); // a new line still finds its hóa đơn
    // A third photo is compared with both.
    const third = check([sent(noon), sent(evening, undefined, 2, new Date('2026-12-22T23:00:00+07:00')), sent(evening, undefined, 3, new Date('2026-12-22T23:30:00+07:00'))], []);
    expect(why(third).slice(7)).toEqual([['already'], ['already'], ['already'], ['already'], ['already']]);
  });
  it('one customer paying twice that day is two lines, also on the second photo', () => {
    const twice = page([line(1), line(2), line(3, { plate: '10001', phone: '0900000001' }), line(4, { plate: '10001', phone: '0900000001', cash: 101 })]);
    expect(why(check([sent(page([line(1), line(2)])), sent(twice, undefined, 2)], [])).slice(2)).toEqual([['already'], ['already'], ['new_line'], ['new_line']]);
  });
  it('the same lines under another day: the page waits; one or two regular customers do not make it the same page', () => {
    const other = (n: number) => sent(page(Array.from({ length: n }, (_, i) => line(i + 1)), { date: '2026-12-21' }), undefined, 2);
    expect(why(check([sent(page([line(1), line(2), line(3)])), other(3)], [])).slice(3)).toEqual([['page_twice'], ['page_twice'], ['page_twice']]);
    expect(why(check([sent(page([line(1), line(2)])), other(2)], [])).slice(2)).toEqual([[], []]);
  });
  it('compared with what is on the page now, and what is in the books comes before an older photo', () => {
    const read = page([line(1), line(2), line(3)]);
    const now = page([line(1), line(2, { cash: 500 })]); // line 2 corrected, line 3 taken away by a person
    const saved: Page = { ...sent(read, undefined, 2, new Date('2026-12-23T09:00:00+07:00')), saved: { id: 7, now } };
    const late = check([sent(page([line(1), line(2, { cash: 500 }), line(3)])), saved], []);
    expect(late.lines.filter((l) => l.pagePhotoId === 1).map((l) => l.reasons)).toEqual([['already'], ['already'], ['new_line']]);
  });
  it('two different pages of one day both count', () => {
    expect(why(check([sent(page([line(1), line(2)])), sent(page([line(3), line(4)]), undefined, 2)], []))).toEqual([[], [], [], []]);
  });
  it('empty rows are left out, repeated or missing row numbers get their own', () => {
    const empty = line(3, { plate: null, phone: null, service: ' ', cash: null });
    const r = check([sent(page([line(1), { ...line(2), row: 1 }, empty, { ...line(4), row: null }]))], []);
    expect(r.lines.map((l) => l.rowNo)).toEqual([1, 2, 4]);
  });
});

describe('a line without hóa đơn', () => {
  it('needs plate, phone and amount', () => {
    const one = (o: Partial<L>) => why(check([sent(page([line(1, o)]))], []))[0];
    expect(one({ plate: null })).toEqual(['no_plate']);
    expect(one({ plate: '123' })).toEqual(['no_plate']);
    expect(one({ phone: null })).toEqual(['no_phone']);
    for (const phone of ['9000000001', '090000000', '0100000001']) expect(one({ phone })).toEqual(['bad_phone']);
    expect(one({ cash: null })).toEqual(['no_amount']);
    expect(one({ unclear: ['phone'] })).toEqual(['unclear']);
    expect(one({ unclear: ['service'], phone: '0900 000 001', plate: '100.01' })).toEqual([]);
  });
  it('needs two readings that agree', () => {
    const p = page([line(1), line(2)]);
    expect(why(check([sent(p, null)], []))).toEqual([['readings_differ'], ['readings_differ']]);
    expect(why(check([sent(p, page([line(1), line(2, { phone: '0900000003' })]))], []))).toEqual([[], ['readings_differ']]);
    // One reading saw the word "Bill": a hóa đơn may be missing.
    expect(why(check([sent(p, page([line(1), big(2)]))], []))).toEqual([[], ['no_bill']]);
  });
  it('a known plate is asked about only when the phone is almost the known one', () => {
    const p = [sent(page([line(1)]))]; // 0900000001
    const known = (...phones: string[]) => why(check(p, [], new Map([['10001', phones]])))[0];
    expect(known('0900000007')).toEqual(['other_phone']);
    expect(known('0900000010')).toEqual(['other_phone']); // two digits swapped
    expect(known('0900000222')).toEqual([]); // three digits: another customer
    expect(known('0911111111')).toEqual([]);
    expect(known('0911111111', '0900000007')).toEqual(['other_phone']);
    expect(known('0900000007', '0900000001')).toEqual([]); // this phone is known too
  });
  it('an amount too big to be thousands is not multiplied', () => {
    expect([dong(500_000), dong(500_001), dong(-1), dong(1.5), dong(0)]).toEqual([500_000_000, null, null, null, 0]);
    const r = check([sent(page([line(1, { cash: 3_229_000 }), line(2)]))], []);
    expect(r.lines[0]).toMatchObject({ cash: null, reasons: ['page_total', 'no_amount'] });
  });
});

describe('a Bill line and its hóa đơn', () => {
  const day = (...bills: Bill[]) => check([sent(page([big(1), line(2)]), null)], bills);
  it('equal on both papers: Confirm, no second reading needed', () => {
    const r = check([sent(page([big(1)]), null)], [bill(1)]);
    expect(why(r)).toEqual([[]]);
    expect(r.lines[0].billPhotoId).toBe(101);
    expect(r.bills).toEqual([{ photoId: 101, plate: '10001', phone: '0900000001', total: 101_000, reasons: [] }]);
  });
  it('one thing different: Draft on both papers, with the reason', () => {
    const cases: [Partial<BillReading>, string][] = [
      [{ plate: '10009' }, 'bill_plate'],
      [{ phone: '0900000009' }, 'bill_phone'],
      [{ items: [{ work: 'x', amount: 90 }], written_total: 90 }, 'bill_amount'],
      [{ date: '2026-12-20' }, 'bill_date'],
      [{ written_total: 90 }, 'bill_total'],
      [{ unclear: ['phone'] }, 'unclear'],
    ];
    for (const [o, reason] of cases) {
      const r = day(bill(1, o));
      expect(r.lines[0].reasons).toEqual([reason]);
      expect(r.bills[0].reasons).toEqual([reason]);
    }
  });
  it('no written total, or a day that cannot be read, is fine when the rest is equal', () => {
    for (const o of [{ written_total: null }, { date: null }, { items: [{ work: 'x', amount: null }] }]) expect(day(bill(1, o)).lines[0].reasons).toEqual([]);
  });
  it('missing, extra and doubled hóa đơn', () => {
    expect(day().lines[0].reasons).toEqual(['no_bill']);
    const extra = day(bill(1), bill(7));
    expect([extra.lines[0].reasons, extra.bills[1].reasons]).toEqual([[], ['not_in_ledger']]);
    const twice = day(bill(1), bill(1, {}, 200));
    expect([twice.lines[0].reasons, ...twice.bills.map((b) => b.reasons)]).toEqual([['two_bills'], ['two_bills'], ['two_bills']]);
  });
  it('one customer with two visits on a day: each hóa đơn goes to its own line', () => {
    const same = { plate: '10001', phone: '0900000001' };
    const r = check([sent(page([big(1), big(2, same)]))], [bill(2, same), bill(1)]);
    expect(r.lines.map((l) => [l.billPhotoId, l.reasons])).toEqual([[101, []], [102, []]]);
  });
  it('with a page photographed twice the hóa đơn stays with the first page', () => {
    const p = page([big(1), line(2)]);
    const r = check([sent(p), sent(p, undefined, 2)], [bill(1)]);
    expect(r.lines.map((l) => [l.pagePhotoId, l.billPhotoId, l.reasons.length > 0])).toEqual([[1, 101, false], [1, null, false], [2, null, true], [2, null, true]]);
    expect(r.bills[0].reasons).toEqual([]);
  });
});

describe('which page was sent before', () => {
  const lines = [1, 2, 3, 4].map((r) => line(r));
  const there = (id: number, first: PageReading, now = first) => ({ id, first, now });
  const id = (p: PageReading, ...earlier: ReturnType<typeof there>[]) => pageBefore(p, earlier)?.id ?? null;
  it('the one with the same lines, also under another day', () => {
    const other = page([7, 8, 9].map((r) => line(r)));
    expect(id(page(lines), there(1, page(lines, { date: '2026-12-21' })), there(2, other))).toBe(1);
  });
  it('the most lines in common, then the same day', () => {
    expect(id(page(lines), there(1, page(lines.slice(0, 2))), there(2, page(lines, { date: '2026-12-21' })))).toBe(2);
    expect(id(page(lines), there(1, page(lines)), there(2, page(lines, { date: '2026-12-21' })))).toBe(1);
  });
  it('none: another page, or its lines were removed since', () => {
    expect(id(page(lines), there(1, page([7, 8, 9].map((r) => line(r)))))).toBeNull();
    expect(id(page(lines), there(1, page(lines, { date: '2026-12-21' }), page([])))).toBeNull();
  });
  it('agrees with the check: a page it calls "twice" always has a page before it', () => {
    const [a, b] = [page(lines, { date: '2026-12-21' }), page(lines)];
    expect(why(check([sent(a), sent(b, undefined, 2)], [])).slice(4).every((r) => r.includes('page_twice'))).toBe(true);
    expect(id(b, there(1, a))).toBe(1);
  });
});
