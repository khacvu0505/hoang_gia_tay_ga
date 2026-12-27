// Made-up people and amounts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Attendance, pay, type Rule } from './calc';
import { amountText, changesOf, daysText, differs, EMPTY, type FileRow, fundOf, type Line, linesOf, manyOff, nextOf, offNotes, overtimeOf, type PayBook, type PayRow, paySheets, stepsOf, totalsOf, wholeMonth } from './pay';
import { slipsHtml } from './slip';

const RULE: Rule = { stdDays: 30, freeOff: 3, factor: 1.5, lateFine: 50_000 };
const line = (o: Partial<Line> = {}): Line => ({ ...EMPTY, title: 'Thợ', base: 9_000_000, ...o });
const at = (o: Partial<Attendance> = {}) => ({ off: 0, late: 0, work: 30, partMonth: false, noData: 0, ...o });
const row = (id: number, l: Line | null, a: PayRow['attendance'], rule = RULE): PayRow => ({ staffId: id, code: `NV${id}`, name: `Người ${id}`, branchId: 1, branch: 'CN01', line: l, copiedFrom: null, attendance: a, partMonth: a?.partMonth ?? false, pay: l && pay(l, a, rule) });
const book = (rows: PayRow[], o: Partial<PayBook> = {}): PayBook => ({ month: '2026-11', rule: RULE, over: true, closed: null, emptyDays: [], rows, ...o });

it('the calculation is the same file as in the API', () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
  expect(read('./calc.ts')).toBe(read('../../../api/src/payroll/calc.ts'));
});

describe('the calculation in words', () => {
  const words = (l: Line, a: Attendance | null) => daysText(l, a, pay(l, a, RULE), RULE);
  it('says how the days came about', () => {
    expect(words(line(), at())).toBe('30 ngày chuẩn');
    expect(words(line(), at({ off: 6 }))).toBe('30 ngày chuẩn − 6 ngày nghỉ − 3 ngày trừ thêm (nghỉ hơn 3 ngày thì mỗi ngày trừ 1,5)');
    expect(words(line({ work: 15 }), at())).toBe('15 ngày đi làm, gõ tay');
    expect(words(line(), at({ work: 12.5, partMonth: true }))).toBe('12,5 ngày đã làm (vào làm hoặc nghỉ việc giữa tháng)');
    expect(words(line(), null)).toBe('');
  });
  it('the lines add up to what is paid out', () => {
    const l = line({ bonus: 200_000, advance: 1_000_000, insurance: 300_000, transfer: 100_000, paidLeave: 1 });
    const p = pay(l, at({ off: 2, late: 2 }), RULE);
    const steps = stepsOf(l, at({ off: 2, late: 2 }), p, RULE);
    expect(steps.reduce((a, s) => a + s.amount, 0)).toBe(p.net);
    expect(steps[0].note).toBe('9.000.000 ÷ 30 × 29 ngày (có 1 ngày phép). 30 ngày chuẩn − 1 ngày nghỉ.');
    expect(stepsOf(line(), at(), pay(line(), at(), RULE), RULE)).toHaveLength(1); // nothing about lines of 0
    const none = { ...RULE, lateFine: null };
    expect(stepsOf(line(), at({ late: 1 }), pay(line(), at({ late: 1 }), none), none).at(-1)).toMatchObject({ amount: 0, note: 'Chưa có mức phạt nên chưa trừ.' });
  });
});

it('totals and what to know before reading them', () => {
  const none = { ...RULE, lateFine: null };
  const rows = [row(1, line({ advance: 1_000_000 }), at()), row(2, line(), at({ late: 1 }), none), row(3, line(), null), row(4, null, at())];
  expect(totalsOf(rows)).toEqual({ people: 3, total: 27_000_000, advance: 1_000_000, net: 17_000_000, noFine: 1, unknown: 1 });
});

describe('what to do next', () => {
  const none = { ...RULE, lateFine: null };
  const good = row(1, line(), at());
  it('one state for the month', () => {
    expect(nextOf(book([row(4, null, at())])).state).toBe('empty');
    expect(nextOf(book([good], { over: false })).state).toBe('running');
    expect(nextOf(book([good])).state).toBe('ready');
    expect(nextOf(book([row(3, line(), null), row(4, null, null)], { emptyDays: ['2026-11-01'] })).todo.map((t) => t.key)).toEqual(['upload']); // no attendance yet: not "type it for everybody"
    expect(nextOf(book([row(3, line(), null)], { closed: { at: '', by: '' } }))).toEqual({ state: 'closed', todo: [], notes: [] });
  });
  it('what stops the closing is apart from what is only good to know', () => {
    const n = nextOf(book([good, row(2, line(), at({ late: 1 }), none), row(3, line(), null), row(4, null, at()), { ...row(5, line(), at()), copiedFrom: '2026-10' }], { emptyDays: ['2026-11-02', '2026-11-03'] }));
    expect(n.state).toBe('todo');
    expect(n.todo.map((t) => [t.key, t.people.map((r) => r.staffId)])).toEqual([['fine', []], ['attendance', [3]]]);
    expect(n.notes.map((t) => t.text)).toEqual([
      '1 người đang dùng lại mức lương tháng 10/2026, chưa có tạm ứng, thưởng, BHXH của tháng này.', '1 người chưa có lương, sẽ không nằm trong bảng:', 'Chưa nhập chấm công ngày 02/11 đến 03/11. Đang tạm tính như đi làm đủ, nhập vào thì lương tự tính lại.',
    ]);
  });
});

it('too many days off, and a whole month without attendance: who is in the lists', () => {
  const free = row(1, line({ noExtra: true }), at({ off: 8 }));
  const more = row(2, line(), at({ off: 4 }));
  const others = [row(3, line(), at({ off: 3 })), row(4, line({ off: 9, work: 15 }), null), row(5, line(), at({ off: 9, work: 12, partMonth: true })), row(6, null, at({ off: 9 }))];
  const b = book([free, more, ...others]);
  expect(manyOff(b).map((r) => r.staffId)).toEqual([1, 2]);
  expect(nextOf(b).notes[0]).toMatchObject({ key: 'extra', text: '2 người nghỉ hơn 3 ngày: 1 người bị trừ thêm, 1 người được miễn.' });
  expect(manyOff({ ...b, rule: { ...RULE, factor: 1 } })).toEqual([]);

  const boss = row(7, line(), null);
  const began = { ...row(8, line(), null), partMonth: true };
  expect(wholeMonth(book([boss, began, row(9, line({ off: 0 }), null), row(10, null, null), more])).map((r) => r.staffId)).toEqual([7]);
  const kept = { ...row(11, line({ off: 0 }), null), copiedFrom: '2026-10' };
  expect(nextOf(book([kept, more])).notes.find((n) => n.key === 'full')).toMatchObject({ text: '1 người không có chấm công, tính đủ công như tháng trước:', people: [kept] });
});

it('under "Nghỉ" stands only what changes the pay', () => {
  const notes = (l: Partial<Line>, a: Parameters<typeof at>[0] | null) => offNotes(row(1, line(l), a ? at(a) : null), RULE);
  expect(notes({}, { off: 1 })).toEqual([]);
  expect(notes({}, { off: 4 })).toEqual(['trừ thêm 2 ngày']);
  expect(notes({ noExtra: true }, { off: 4 })).toEqual(['được miễn trừ thêm']);
  expect(notes({ noExtra: true }, { off: 1 })).toEqual([]);
  expect(notes({ off: 4, overtime: 1.5 }, { off: 1 })).toEqual(['trừ thêm 2 ngày', 'gõ tay']);
  expect(notes({ work: 10 }, { off: 5 })).toEqual(['trả 10 ngày đi làm, gõ tay']);
  expect(notes({}, { off: 2, work: 15, partMonth: true })).toEqual(['trả 15 ngày đi làm']);
  expect(notes({}, null)).toEqual([]);
  expect(offNotes(row(1, null, at()), RULE)).toEqual([]);
});

it('overtime stands apart from the days off, and is 0 when it is not in the pay', () => {
  expect(overtimeOf(row(1, line({ overtime: 0.5 }), at({ off: 1 })))).toBe(0.5);
  expect(overtimeOf(row(1, line({ overtime: 0.5, work: 20 }), at()))).toBe(0);
  expect(overtimeOf(row(1, null, at()))).toBe(0);
});

it('what each branch costs: advances are not taken off, a fine is, and who is not calculated is counted apart', () => {
  const two = (r: PayRow): PayRow => ({ ...r, branchId: 2, branch: 'CN02' });
  const b = book([row(1, line({ advance: 2_000_000, insurance: 500_000, transfer: 1_000_000 }), at({ late: 1 })), two(row(2, line({ bonus: 300_000 }), at())), two(row(3, line(), at({ off: 1 }))), two(row(4, line(), null)), two(row(5, null, at()))]);
  expect(fundOf(b)).toEqual({
    branches: [{ id: 2, code: 'CN02', people: 3, unknown: 1, fund: 18_000_000 }, { id: 1, code: 'CN01', people: 1, unknown: 0, fund: 8_950_000 }],
    total: 26_950_000,
  });
  expect(fundOf(book([row(1, line(), at({ late: 1 }), { ...RULE, lateFine: null })]))).toMatchObject({ total: 9_000_000 });
});

it('Excel: a line for each branch and one for all; a sum with somebody missing is not given', () => {
  const rows = [row(1, line({ advance: 1_000_000 }), at()), { ...row(2, line(), at()), branch: 'CN02' }, { ...row(3, line(), null), branch: 'CN02' }];
  const [s] = paySheets(book(rows), rows, 'tất cả');
  const heads = s.rows[3].map((c) => (c as { bold: string }).bold);
  const sums = s.rows.filter((r) => typeof r[0] === 'object');
  const get = (h: string) => sums.slice(-3).map((r) => (r[heads.indexOf(h)] as { bold: unknown }).bold);
  expect(get('Mã NV')).toEqual(['Tổng CN01', 'Tổng CN02', 'Tổng 2 chi nhánh']);
  expect(get('Tạm ứng')).toEqual([1_000_000, 0, 1_000_000]);
  expect(get('THỰC NHẬN')).toEqual([8_000_000, 'chưa đủ số', 'chưa đủ số']);
});

describe('the file of the client', () => {
  const file = (staffId: number, l: Partial<Line>): FileRow & { staffId: number } => ({ row: 5, code: `NV${staffId}`, name: null, branch: '394 NCT', staffId, branchId: 1, line: line({ stdDays: 30, off: 0, late: 0, ...l }) });
  const b = book([row(1, null, at({ off: 2, late: 1 })), row(2, null, null)]);
  it('by the attendance: only for people who have some', () => {
    const [x, y] = linesOf([file(1, { off: 8, work: 5 }), file(2, { off: 6 })], b, false);
    expect(x).toMatchObject({ staffId: 1, off: null, late: null, work: null, stdDays: null, base: 9_000_000 });
    expect(y).toMatchObject({ off: 6, late: 0 });
    expect(linesOf([file(1, { off: 8, work: 5, stdDays: 26 })], b, true)[0]).toMatchObject({ off: 8, late: 0, work: 5, stdDays: 26 });
  });
  it('a column the file does not have leaves what is saved alone', () => {
    const saved = line({ advance: 2_000_000, off: 1, noExtra: true, stdDays: 26 });
    const b2 = book([row(1, saved, at({ off: 2 }))]);
    const [{ staffId: _, ...now }] = linesOf([file(1, { base: 9_500_000, off: null, late: null, stdDays: null })], b2, false, ['advance', 'off', 'late', 'work', 'noExtra', 'stdDays']);
    expect(now).toEqual({ ...saved, base: 9_500_000 });
    expect(changesOf(saved, now)).toEqual(['Lương cơ bản 9.000.000 → 9.500.000']);
    expect(changesOf(saved, saved)).toEqual([]);
    expect(changesOf(line({ off: 2 }), line({ note: 'x' }))).toEqual(['Nghỉ không lương 2 → theo app', 'Ghi chú trống → x']);
  });
  it('counts who differs', () => {
    expect(differs([file(1, { off: 2, late: 1 }), file(2, { off: 9 })], b)).toBe(0);
    expect(differs([file(1, { off: 1, late: 1, paidLeave: 1 })], b)).toBe(0); // the paid day is an off day in the attendance
    expect(differs([file(1, { off: 8, late: 1 })], b)).toBe(1);
    expect(differs([file(1, { off: 2, late: 1, work: 15 })], b)).toBe(1);
  });
});

it('Excel: the columns of the client, only people with pay', () => {
  const [s] = paySheets(book([row(1, line({ noExtra: true }), at({ off: 5, late: 1 })), row(2, null, at()), row(3, line(), at({ work: 12, partMonth: true }))]), [row(1, line({ noExtra: true }), at({ off: 5, late: 1 })), row(2, null, at()), row(3, line(), at({ work: 12, partMonth: true }))], 'CN01');
  const heads = s.rows[3].map((c) => (c as { bold: string }).bold);
  const get = (r: number, h: string) => s.rows[r][heads.indexOf(h)];
  expect(s.rows).toHaveLength(7);
  expect([get(6, 'Mã NV'), get(6, 'Họ tên'), get(6, 'Lương cơ bản'), get(6, 'Tổng thu nhập'), get(6, 'THỰC NHẬN')]).toEqual([{ bold: 'Tổng CN01' }, null, null, { bold: 18_000_000 }, { bold: 11_050_000 }]);
  expect([get(4, 'Nghỉ không lương'), get(4, 'Miễn x1,5'), get(4, 'Số lần đi trễ'), get(4, 'THỰC NHẬN')]).toEqual([5, 'x', 1, 7_450_000]);
  expect([get(5, 'Công nhập tay'), get(5, 'Thu nhập theo công')]).toEqual([12, 3_600_000]);
  expect(s.widths).toHaveLength(heads.length);
});

it('payslip: the amounts, and a name cannot bring its own code', () => {
  const r = { ...row(1, line({ advance: 1_000_000 }), at({ off: 5 })), name: '<img src=x onerror=alert(1)>' };
  const html = slipsHtml([r, row(2, line(), at())], '2026-11', RULE, '/logo.webp', 'CN01');
  for (const t of ['Tháng 11/2026', '&lt;img src=x', '9.000.000', '1.000.000', '5.750.000', 'nghỉ vượt 3 ngày x1,5']) expect(html).toContain(t);
  expect(html).not.toContain('<img src=x');
  expect(html.match(/<section>/g)).toHaveLength(2); // one page each
});

it('an amount box: typed with dots, or pasted with decimals', () => {
  expect(['7.000.00', '7.0005', '1.500.000 đ', '-300', '5000000.00', '5,000,000.00', '5.000.000,00', '8,600,000 đ', '5.310.000', 'abc', ''].map(amountText)).toEqual(['700000', '70005', '1500000', '-300', '5000000', '5000000', '5000000', '8600000', '5310000', '', '']);
});
