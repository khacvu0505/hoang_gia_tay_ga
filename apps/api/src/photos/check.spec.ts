// Every rule that decides Confirm or Draft. Made-up plates and phones.
import { billDate, type Bill, type BillReading, check, dong, type Page, pageBefore, type PageReading, withAdded } from './check.js';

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

it('works added under the first sum of a hóa đơn are items, only when the written total proves it', () => {
  const r = bill(1, { items: [{ work: 'Dây curoa', amount: 3359 }], written_total: 3629, notes: 'Máy kêu + Láp gào\nNhớt Máy + 180\nNhớt Láp + 90' }).reading;
  const added = [...r.items, { work: 'Nhớt Máy', amount: 180 }, { work: 'Nhớt Láp', amount: 90 }];
  expect(withAdded(r)).toEqual({ ...r, items: added, notes: 'Máy kêu + Láp gào' });
  expect(withAdded({ ...r, notes: 'Nhớt Máy +180, Nhớt Láp +90' })).toEqual({ ...r, items: added, notes: null });
  for (const o of [{ written_total: 3359 }, { written_total: 3630 }, { written_total: null }, { notes: null }, { notes: 'Tặng Bảo Dưỡng 270' }]) expect(withAdded({ ...r, ...o })).toEqual({ ...r, ...o });
});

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
    for (const o of [{ written_cash_total: 999 }, { written_transfer_total: 5 }, { written_income_total: 999 }])
      expect(why(check([sent(page([line(1), line(2)], o))], []))).toEqual([['page_total'], ['page_total']]);
  });
  it('only Tổng thu written: compared with it alone; without it a line needs its hóa đơn', () => {
    const mixed = [line(1), line(2, { cash: null, transfer: 250 })];
    const only = { written_cash_total: null, written_transfer_total: null };
    expect(why(check([sent(page(mixed, only))], []))).toEqual([[], []]);
    expect(why(check([sent(page(mixed, { ...only, written_income_total: 999 }))], []))).toEqual([['page_total'], ['page_total']]);
    expect(why(check([sent(page([line(1), big(2)], { written_income_total: null }))], [bill(2)]))).toEqual([['no_total'], []]);
  });
  it('with a day that cannot be right', () => {
    for (const date of [null, 'x', '2026-02-31', '2026-12-23', '2026-06-01', '2025-12-22']) expect(why(check([sent(page([line(1)], { date }))], []))).toEqual([['page_date']]);
    for (const date of [DAY, '2026-12-15', '2026-12-14', '2026-11-01']) expect(why(check([sent(page([line(1)], { date }))], []))).toEqual([[]]);
    // Sent late: both readings must say so.
    const late = page([line(1)], { date: '2026-12-14' });
    for (const second of [null, page([line(1)], { date: '2026-12-11' })]) expect(why(check([sent(late, second)], []))[0]).toContain('page_date');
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
    expect(one({ phone: null })).toEqual([]); // counts, only no customer
    expect(one({ phone: null, plate: null })).toEqual(['no_plate', 'no_phone']);
    expect(one({ cash: null })).toEqual(['no_amount']);
    expect(one({ unclear: ['phone'] })).toEqual(['unclear']);
    expect(one({ unclear: ['service'], phone: '0900 000 001', plate: '100.01' })).toEqual([]);
  });
  it('a phone that cannot be one counts as none: no warning; a good one on the hóa đơn is taken, and money still has to be right', () => {
    for (const phone of ['9000000001', '090000000', '0690000001']) {
      expect(check([sent(page([line(1, { phone })]))], []).lines[0]).toMatchObject({ phone: null, read: { phone }, reasons: [] });
      const joined = (o: Partial<BillReading>) => check([sent(page([big(1, { phone })]))], [bill(1, o)]).lines[0];
      expect(joined({})).toMatchObject({ phone: '0900000001', reasons: [] });
      expect(joined({ phone })).toMatchObject({ phone: null, reasons: [] });
      expect(joined({ phone: null, items: [{ work: 'x', amount: 7 }], written_total: 7 }).reasons).toContain('bill_amount');
    }
    expect(check([sent(page([big(1)]))], [bill(1, { phone: '0690000001' })]).lines[0]).toMatchObject({ phone: '0900000001', reasons: [] });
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
  it('hóa đơn: an amount that cannot be read is not called a wrong sum, and one amount for all works is the total', () => {
    const one = (o: Partial<BillReading>) => why(check([sent(page([big(1, { cash: 1700 })]))], [bill(1, o)]))[0];
    expect(one({ items: [{ work: 'a; b; c', amount: 1_700_000 }], written_total: null })).toEqual([]);
    expect(one({ items: [{ work: 'a', amount: null }, { work: 'b', amount: 1700 }], written_total: null })).toEqual([]);
    expect(one({ items: [{ work: 'a', amount: 1_700_500 }], written_total: null })).toEqual(['bill_unread']);
    expect(one({ items: [{ work: 'a', amount: null }], written_total: null })).toEqual(['bill_unread']);
    expect(one({ items: [{ work: 'a', amount: 1700 }, { work: 'b', amount: 1700 }], written_total: 1700 })).toEqual(['bill_amount', 'bill_total']);
  });
  it('50 million or more waits for a person, also when the page adds up or the hóa đơn says the same', () => {
    const one = (l: L, bills: Bill[] = []) => why(check([sent(page([l]))], bills))[0];
    expect([one(line(1, { cash: 49_999 })), one(line(1, { cash: 50_000 })), one(line(1, { cash: 180_000 }))]).toEqual([[], ['big_amount'], ['big_amount']]);
    expect(one(line(1, { cash: 30_000, transfer: 20_000 }))).toEqual(['big_amount']);
    expect(one(big(1, { cash: 180_000 }), [bill(1, { items: [{ work: 'x', amount: 180_000 }], written_total: 180_000 })])).toEqual(['big_amount']);
  });
  it('an amount too big to be thousands is not multiplied', () => {
    expect([dong(500_000), dong(500_001), dong(-1), dong(1.5), dong(0)]).toEqual([500_000_000, null, null, null, 0]);
    // Full đồng: only the unit differs.
    expect([dong(1700), dong(1_700_000), dong(1_700_500), dong(500_000_000), dong(500_001_000)]).toEqual([1_700_000, 1_700_000, null, 500_000_000, null]);
    const full = (amount: number) => bill(2, { items: [{ work: null, amount }], written_total: null });
    const one = (amount: number) => why(check([sent(page([line(1), big(2, { cash: 1700 })]))], [full(amount)]))[1];
    expect([one(1_700_000), one(1_800_000)]).toEqual([[], ['bill_amount']]);
    const r = check([sent(page([line(1, { cash: 3_229_500 }), line(2)]))], []);
    expect(r.lines[0]).toMatchObject({ cash: null, reasons: ['page_total', 'no_amount'] });
    expect(check([sent(page([line(1, { cash: 3_229_000 })]))], []).lines[0]).toMatchObject({ cash: 3_229_000, reasons: [] });
  });
});

describe('a page with no total and no day, as many branches write it', () => {
  const none = { written_cash_total: null, written_transfer_total: null, written_income_total: null };
  const plain = (rows: number[], o: Partial<PageReading> = {}) => page(rows.map((r) => line(r, { phone: null })), { ...none, ...o });
  const paper = (row: number, o: Partial<BillReading> = {}, photoId?: number) => bill(row, { phone: null, ...o }, photoId);
  it('a hóa đơn with the same plate and amount proves a line; without one it waits', () => {
    expect(why(check([sent(plain([1, 2]))], [paper(1)]))).toEqual([[], ['no_phone', 'no_total']]);
    // 950 in the sổ thu, 750 on the hóa đơn that shows no plate: not joined, both wait.
    const r = check([sent(plain([1, 2]))], [paper(1), paper(2, { plate: null, items: [{ work: 'x', amount: 7 }], written_total: 7 })]);
    expect([why(r), r.bills[1].reasons]).toEqual([[[], ['no_phone', 'no_total']], ['not_in_ledger']]);
    expect(why(check([sent(plain([1]))], [paper(1, { plate: '10099', phone: '0900000001' })]))[0]).toContain('no_total');
  });
  it('a phone only on the hóa đơn is taken; a wrong one is left out', () => {
    const of = (phone: string) => check([sent(plain([1]))], [paper(1, { phone })]).lines[0];
    expect(of('0900000001')).toMatchObject({ phone: '0900000001', reasons: [] });
    expect(of('090000')).toMatchObject({ phone: null, reasons: [] });
  });
  it('takes its day from two matching hóa đơn that say the same, never from one or when they differ', () => {
    const p = plain([1, 2, 3], { date: null });
    const day = (...b: Bill[]) => {
      const r = check([sent(p)], b);
      return [r.pages[0].date, ...why(r).map((x) => x.length === 0)];
    };
    expect(day(paper(1), paper(2))).toEqual([DAY, true, true, false]);
    expect(day(paper(1), paper(2), paper(3, { date: null }))).toEqual([DAY, true, true, true]);
    expect(day(paper(1))).toEqual([null, false, false, false]);
    expect(day(paper(1), paper(2), paper(3, { date: '2026-12-21' }))).toEqual([null, false, false, false]);
    expect(day(paper(1, { date: '2026-02-24' }), paper(2, { date: '2026-02-24' }))).toEqual([null, false, false, false]);
  });
  it('the same page and its hóa đơn photographed twice, all without a day on the page: counted once', () => {
    const p = plain([1, 2], { date: null });
    const again = [paper(1, {}, 201), paper(2, {}, 202)];
    expect(why(check([sent(p), sent(p, p, 2)], [paper(1), paper(2)]))).toEqual([[], [], ['already'], ['already']]);
    // The hóa đơn twice too: nothing counts by itself, a person looks.
    expect(why(check([sent(p), sent(p, p, 2)], [paper(1), paper(2), ...again]))).toEqual([['page_date', 'no_phone', 'two_bills'], ['page_date', 'no_phone', 'two_bills'], ['already'], ['already']].map((x) => expect.arrayContaining(x.slice(-1))));
    // The first one is in the books with its day; the second must not take that day from its own copies of the hóa đơn.
    const saved = { ...sent({ ...p, date: DAY }), dated: true, saved: { id: 1, now: { ...p, date: DAY } } };
    const late = check([saved, sent(p, p, 2)], [paper(1), paper(2), ...again]);
    expect(late.pages.map((x) => x.date)).toEqual([DAY, null]);
    expect(why(late).map((x) => x.includes('page_date'))).toEqual([false, false, true, true]);
    // Once a person says it is the same day, it is seen as the same page.
    const second = { ...sent({ ...p, date: DAY }, p, 2), dated: true, saved: { id: 2, now: { ...p, date: DAY } } };
    expect(why(check([second, saved], [paper(1), paper(2)]))).toEqual([[], [], ['already'], ['already']]);
  });
  it('a day a person chose is not doubted again, also an old one', () => {
    const p = plain([1], { date: '2026-05-01' });
    expect(why(check([sent(p)], [paper(1, { date: null })]))).toEqual([['page_date', 'no_phone']]);
    expect(why(check([{ ...sent(p), dated: true }], [paper(1, { date: null })]))).toEqual([[]]);
  });
});

describe('one paper corrects the other', () => {
  const none = { written_cash_total: null, written_transfer_total: null, written_income_total: null };
  const plain = (...l: L[]) => page(l, none);
  const l1 = (o: Partial<L> = {}) => line(1, { phone: null, ...o });
  const paper = (row: number, o: Partial<BillReading> = {}, photoId?: number): Bill => ({ ...bill(row, { phone: null, bike: 'Vision', ...o }, photoId), uploadedAt: SENT });
  const one = (l: L, b: Bill, known?: Map<string, string[]>, bikes?: Map<string, string>) => {
    const r = check([sent(plain(l))], [b], known, bikes);
    return { ...r.lines[0], fixed: r.bills[0].fixed };
  };
  it('a plate with one misread digit counts, and the sổ thu goes first; one not read at all is filled in', () => {
    expect(one(l1(), paper(1, { plate: '10007' }))).toMatchObject({ plate: '10001', reasons: [], fixed: { plate: '10001' } });
    const phone = '0900000001';
    expect(one(l1({ phone }), paper(1, { plate: '10007', phone }), new Map([['10001', [phone]]]))).toMatchObject({ plate: '10001', reasons: [], fixed: { plate: '10001' } });
    // Two digits off, but another reading of the same photo is closer (CN06, 23/12).
    const twice = (...plates: (string | null)[]) => one(l1(), { ...paper(1, { plate: '10077' }), plates });
    expect(twice('10007')).toMatchObject({ billPhotoId: 101, plate: '10001', reasons: [], fixed: { plate: '10001' } });
    expect(twice('100.01')).toMatchObject({ billPhotoId: 101, reasons: [], fixed: { plate: '10001' } });
    for (const p of [null, '10078']) expect(twice(p).billPhotoId).toBeNull();
    expect(one(l1(), paper(1, { plate: null, unclear: ['plate'] }))).toMatchObject({ reasons: [], fixed: { plate: '10001' } });
    // The other way round: only the hóa đơn could be read.
    expect(one(l1({ plate: null, unclear: ['plate'] }), paper(1))).toMatchObject({ plate: '10001', read: { plate: null }, reasons: [] });
    // Two digits, or another bike with an unread plate: another visit.
    for (const o of [{ plate: '10077' }, { plate: null, bike: 'SH' }, { plate: null, bike: null }]) expect(one(l1(), paper(1, o)).billPhotoId).toBeNull();
    // The two readings of the page do not agree either: a person looks.
    const unsure = check([sent(plain(l1()), plain(l1({ plate: '10007' })))], [paper(1, { plate: '10007' })]);
    expect([unsure.lines[0].reasons, unsure.bills[0].fixed]).toEqual([['no_phone', 'bill_plate'], null]);
  });
  it('a known customer decides: their plate, with their phone, wins over the sổ thu', () => {
    const b = paper(1, { plate: '10007', phone: '0900000005' });
    expect(one(l1(), b, new Map([['10007', ['0900000005']]]))).toMatchObject({ plate: '10007', phone: '0900000005', read: { plate: '10001' }, reasons: [] });
    expect(one(l1(), b, new Map([['10007', ['0911111111']]])).plate).toBe('10001'); // the plate alone says little
  });
  it('a phone with one misread digit is corrected only by a known customer, else a person is asked', () => {
    const l = l1({ phone: '0900000001' });
    const b = paper(1, { phone: '0900000007' });
    expect(one(l, b).reasons).toEqual(['bill_phone']);
    expect(one(l, b, new Map([['10001', ['0900000007']]]))).toMatchObject({ phone: '0900000007', reasons: [], fixed: { phone: '0900000007' } });
    expect(one(l, b, new Map([['10001', ['0900000001', '0900000007']]])).reasons).toEqual(['bill_phone']);
    // Not on the hóa đơn: fine when both readings of the page say the same.
    expect(one(l, paper(1))).toMatchObject({ reasons: [], fixed: { phone: '0900000001' } });
  });
  it('one misread letter in the bike is corrected; a longer or another name is left alone', () => {
    const bike = (mine: string, theirs: string, known?: string) => {
      const r = one(l1({ bike: mine }), paper(1, { bike: theirs, phone: '0900000001' }), undefined, known ? new Map([['10001 0900000001', known]]) : undefined);
      return [r.bike, r.fixed!.bike];
    };
    expect(bike('W100', 'V 100')).toEqual(['W100', 'W100']);
    expect(bike('W100', 'V 100', 'V100')).toEqual(['V 100', 'V 100']);
    expect(bike('Honda150', 'Honda 150')).toEqual(['Honda150', 'Honda 150']);
    expect(bike('SH', 'SH 150i')).toEqual(['SH', 'SH 150i']);
    expect(bike('Vision', 'Lead')).toEqual(['Vision', 'Lead']);
  });
  it('other money: joined so that the difference shows, nothing corrected, a person decides', () => {
    // The real page of 21/12: 200 cash + 750 transfer, and a hóa đơn of 750 without a plate.
    const l = l1({ plate: '10002', bike: 'Honda150', cash: 200, transfer: 750 });
    const r = check([sent(plain(l))], [paper(1, { plate: null, bike: 'Honda 150', date: null, items: [{ work: 'x', amount: 750 }], written_total: 750, unclear: ['date', 'plate'] })]);
    expect(r.lines[0]).toMatchObject({ plate: '10002', cash: 200_000, transfer: 750_000, billPhotoId: 101, reasons: ['no_phone', 'bill_amount'] });
    expect(r.bills[0]).toMatchObject({ fixed: null, look: true, reasons: ['no_phone', 'bill_amount'] });
    expect(one(l1(), paper(1, { items: [{ work: 'x', amount: 90 }], written_total: 90 }))).toMatchObject({ reasons: ['no_phone', 'bill_amount'], fixed: null });
  });
  it('never when two could fit, on another day, or from photos of another evening', () => {
    const unread = { plate: null, items: [{ work: 'x', amount: 399 }], written_total: 399 };
    const same = (row: number) => line(row, { phone: null, cash: 399 });
    const joined = (l: L[], b: Bill[], o: Partial<PageReading> = {}) => check([sent({ ...plain(...l), ...o })], b).lines.map((x) => x.billPhotoId);
    expect(joined([same(1)], [paper(1, unread)])).toEqual([101]);
    expect(joined([same(1), same(2)], [paper(1, unread)])).toEqual([null, null]);
    expect(joined([same(1)], [paper(1, unread), paper(2, unread)])).toEqual([null]);
    expect(joined([same(1)], [paper(1, { ...unread, date: '2026-12-21' })])).toEqual([null]);
    const late = { ...paper(1, { ...unread, date: null }), uploadedAt: new Date(SENT.getTime() + 2 * 86_400_000) };
    expect(joined([same(1)], [late])).toEqual([null]);
  });
});

describe('a Bill line and its hóa đơn', () => {
  const day = (...bills: Bill[]) => check([sent(page([big(1), line(2)]), null)], bills);
  it('equal on both papers: Confirm, no second reading needed', () => {
    const r = check([sent(page([big(1)]), null)], [bill(1)]);
    expect(why(r)).toEqual([[]]);
    expect(r.lines[0].billPhotoId).toBe(101);
    expect(r.bills).toMatchObject([{ photoId: 101, plate: '10001', phone: '0900000001', total: 101_000, reasons: [] }]);
  });
  it('one thing different: Draft on both papers, with the reason', () => {
    const cases: [Partial<BillReading>, string][] = [
      [{ plate: '10009' }, 'bill_plate'],
      [{ phone: '0900000009' }, 'bill_phone'],
      [{ items: [{ work: 'x', amount: 90 }], written_total: 90 }, 'bill_amount'],
      [{ written_total: 90 }, 'bill_total'],
      [{ unclear: ['phone'] }, 'unclear'],
    ];
    for (const [o, reason] of cases) {
      const r = day(bill(1, o));
      expect(r.lines[0].reasons).toEqual([reason]);
      expect(r.bills[0].reasons).toEqual([reason]);
    }
  });
  it('a day that cannot be right is not used: another reading may help, else it stays empty and a person is asked', () => {
    const of = (...d: (string | null)[]) => billDate(d, SENT);
    expect(of(DAY)).toEqual({ date: DAY, unsure: false, wrong: null });
    expect(of(null)).toEqual({ date: null, unsure: false, wrong: null }); // often not written at all
    expect(of('2016-12-11', DAY)).toEqual({ date: DAY, unsure: false, wrong: null });
    // Only the year is wrong: the one of the upload, also around New Year. Another reading that is right as it is goes first.
    expect(of('2025-12-22', '2025-12-22')).toEqual({ date: DAY, unsure: false, wrong: '2025-12-22' });
    expect(of('2025-12-20', '2026-12-21').date).toBe('2026-12-21');
    expect(billDate(['2027-12-30'], new Date('2027-01-02T10:00:00+07:00'))).toEqual({ date: '2026-12-30', unsure: false, wrong: '2027-12-30' });
    for (const d of ['2025-12-14', '2025-12-23']) expect(of(d).date).toBeNull(); // 8 days before, or still to come
    for (const second of [undefined, null, '2016-12-11', '2099-01-01']) expect(of('2016-12-11', ...(second === undefined ? [] : [second]))).toEqual({ date: null, unsure: true, wrong: null });
    const r = day({ ...bill(1, { date: null }), unsureDate: true });
    expect([r.lines[0].reasons, r.bills[0].reasons]).toEqual([[], []]); // same plate, same money: the day of the page is enough
    const other = day({ ...bill(1, { date: null, plate: '10009' }), unsureDate: true });
    expect(other.bills[0].reasons).toEqual(['bill_plate', 'bill_date_unsure']);
  });
  it('another day, but the same plate and money: takes the day of the sổ thu', () => {
    const other = { date: '2026-12-21' };
    const of = (bills: Bill[], o: Partial<Page> = {}) => {
      const r = check([{ ...sent(page([line(1), line(2), line(3), line(4)])), ...o }], bills);
      return bills.map((b) => [r.lines.find((l) => l.billPhotoId === b.photoId)!.reasons.join(), r.bills.find((x) => x.photoId === b.photoId)!.fixed?.date]);
    };
    const [moved, asked] = [['', DAY], ['bill_date', '2026-12-21']];
    expect(of([bill(1, other)])).toEqual([moved]);
    expect(of([bill(1, { ...other, phone: null, bike: 'VISION' })])).toEqual([moved]);
    expect(of([bill(1, { ...other, phone: null })])).toEqual([moved]); // neither phone nor model could be read (25/12)
    expect(of([bill(1, { ...other, phone: null, bike: 'SH 150' })])).toEqual([moved]);
    expect(of([bill(1, { ...other, phone: '0900000099' })])[0][0]).toBe('bill_phone'); // the phone is still asked about
    expect(of([{ ...bill(1, other), typedDate: true }])).toEqual([asked]); // a person chose it
    expect(of([bill(1, other), bill(2, other), bill(3)])).toEqual([moved, moved, moved]);
    expect(of([bill(1, other), bill(2, other)])).toEqual([moved, moved]);
    // The page was not read twice the same, and more hóa đơn say one other day: perhaps the page was misread. Unless a person chose its day.
    expect(of([bill(1, other), bill(2, other)], { second: null })).toEqual([asked, asked]);
    expect(of([bill(1, other), bill(2, other)], { second: null, dated: true })).toEqual([moved, moved]);
    // Other money: still a person.
    expect(of([bill(1, { ...other, items: [], written_total: 90 })])[0][0]).toBe('bill_amount,bill_date');
  });
  it('a page without a day says nothing about the day of the hóa đơn', () => {
    expect(check([sent({ ...page([big(1)]), date: null }, null)], [bill(1)]).lines[0].reasons).toEqual(['page_date']);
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
