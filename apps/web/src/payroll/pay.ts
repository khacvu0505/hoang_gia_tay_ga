// Bảng lương: types, API calls, and the words and Excel file made from a row. The calculation itself is in calc.ts.
import { api } from '../api';
import { dayRanges, monthLabel, vnNumber } from '../dashboard/month';
import type { Cell, SheetData } from '../sales/xlsx';
import { type Attendance, type Part, PARTS, type Pay, pay, type Rule, type Typed } from './calc';

export type Line = Typed & { title: string; note: string };
export type PayRow = {
  staffId: number; code: string; name: string; branchId: number; branch: string;
  line: Line | null; // null = nobody typed pay for this person yet
  copiedFrom: string | null; // YYYY-MM; null = saved for this month
  attendance: (Attendance & { noData: number }) | null; // null = no sign of this person in the attendance
  /** Began or left inside the month. */
  partMonth: boolean;
  pay: Pay | null;
};
export type Paid = PayRow & { line: Line };
export type PayBook = { month: string; rule: Rule; over: boolean; closed: { at: string; by: string } | null; emptyDays: string[]; rows: PayRow[] };
export type FileRow = { row: number; code: string; name: string | null; branch: string; line: Line; staffId: number | null; branchId: number | null };
export type PayPreview = { sheets: string[]; sheet: string | null; month: string | null; missing: string[]; /** What this file has no column for. */ absent?: (keyof Line)[]; problems: string[]; rows: FileRow[] };

export const loadBook = (month: string) => api<PayBook>(`/payroll/${month}`);
export const saveLines = (month: string, lines: (Line & { staffId: number })[]) => api(`/payroll/${month}/lines`, { method: 'PUT', json: { lines } });
export const saveRule = (month: string, json: Rule) => api(`/payroll/${month}/rule`, { method: 'PUT', json });
export const closeMonth = (month: string) => api(`/payroll/${month}/close`, { method: 'POST' });
export const reopenMonth = (month: string) => api(`/payroll/${month}/close`, { method: 'DELETE' });
export function previewFile(file: File, sheet?: string) {
  const body = new FormData();
  body.append('file', file);
  if (sheet) body.append('sheet', sheet);
  return api<PayPreview>('/payroll/preview', { method: 'POST', body });
}

/** The names of the client's own table. */
export const PART_LABEL: Record<Part, string> = {
  base: 'Lương cơ bản', duty: 'Trách nhiệm', diligence: 'Chuyên cần', allowance: 'Phụ cấp', dinner: 'Cơm tối', lunch: 'Cơm trưa', stay: 'Ngoại trú / Bồi dưỡng', manager: 'Bồi dưỡng quản lý',
};
export const vnd = (n: number) => n.toLocaleString('vi-VN').replace('-', '−');
/** What stands in an amount box, as text a computer reads. Decimals only come from a paste ("5000000.00" out of Excel): left in, they would make the amount 100 times bigger. */
export const amountText = (t: string) =>
  t.replace(/[−–]/g, '-').replace(/[\sđ₫]/g, '').replace(/^(-?(?:\d{4,}|\d{1,3}(?:,\d{3})+))\.\d{1,2}$|^(-?(?:\d{4,}|\d{1,3}(?:\.\d{3})+)),\d{1,2}$/, '$1$2').replace(/[^\d-]/g, '');
const days = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

export const EMPTY: Line = {
  title: '', note: '', base: 0, duty: 0, diligence: 0, allowance: 0, dinner: 0, lunch: 0, stay: 0, manager: 0,
  stdDays: null, noExtra: false, paidLeave: 0, overtime: 0, bonus: 0, insurance: 0, advance: 0, transfer: 0, off: null, late: null, work: null,
};

/** What stands under "Nghỉ" in the table: only what makes the pay differ from "a full month less the days off". */
export function offNotes(r: PayRow, rule: Rule): string[] {
  const { pay: p, line: l, attendance: a } = r;
  if (!p || !l) return [];
  if (l.work !== null) return [`trả ${days(l.work)} ngày đi làm, gõ tay`];
  if (a?.partMonth && l.off === null) return [`trả ${days(p.days!)} ngày đi làm`];
  return [
    p.extra > 0 && `trừ thêm ${days(p.extra)} ngày`,
    l.noExtra && p.off !== null && p.off > rule.freeOff && 'được miễn trừ thêm',
    l.off !== null && 'gõ tay',
  ].filter((t) => t !== false);
}

/** Days of overtime that are in the pay: a typed number of công replaces them. Not a note under "Nghỉ": "1, làm thêm 0,5" was read as one thing. */
export const overtimeOf = (r: PayRow) => (r.pay && r.line && r.line.work === null ? r.line.overtime : 0);

/** How many days are paid and why, in words. Paid leave is not taken off, so it is not named. '' when nobody knows. */
export function daysText(t: Typed, a: Attendance | null, p: Pay, rule: Rule): string {
  if (p.days === null) return '';
  if (t.work !== null) return `${days(p.days)} ngày đi làm, gõ tay`;
  if (a?.partMonth && t.off === null) return `${days(a.work)} ngày đã làm${t.overtime ? `, thêm ${days(t.overtime)}` : ''} (vào làm hoặc nghỉ việc giữa tháng)`;
  const steps = [`${days(p.std)} ngày chuẩn`];
  if (p.off) steps.push(`− ${days(p.off)} ngày nghỉ`);
  if (p.extra) steps.push(`− ${days(p.extra)} ngày trừ thêm (nghỉ hơn ${days(rule.freeOff)} ngày thì mỗi ngày trừ ${days(rule.factor)})`);
  if (t.overtime) steps.push(`+ ${days(t.overtime)} ngày làm thêm`);
  return steps.join(' ');
}

export type Step = { label: string; amount: number; note?: string };
/** From a full month's pay to what is paid out, one line each; lines of 0 are left out. */
export function stepsOf(t: Typed, a: Attendance | null, p: Pay, rule: Rule): Step[] {
  if (p.income === null) return [];
  const paid = days(p.days! + t.paidLeave);
  return [
    { label: 'Lương theo số ngày làm', amount: p.income - t.bonus, note: `${vnd(p.total)} ÷ ${days(p.std)} × ${paid} ngày${t.paidLeave ? ` (có ${days(t.paidLeave)} ngày phép)` : ''}. ${daysText(t, a, p, rule)}.` },
    { label: 'Thưởng / điều chỉnh', amount: t.bonus },
    { label: 'BHXH', amount: -t.insurance },
    { label: 'Tạm ứng', amount: -t.advance },
    { label: 'Đã chuyển khoản', amount: -t.transfer },
    ...(p.fine === null ? [{ label: `Phạt trễ ${p.late} lần`, amount: 0, note: 'Chưa có mức phạt nên chưa trừ.' }] : [{ label: `Phạt trễ ${p.late} lần`, amount: -p.fine }]),
  ].filter((s) => s.amount !== 0 || s.note);
}

export type Totals = { people: number; total: number; advance: number; net: number; /** People whose fine is not in `net`. */ noFine: number; /** People with pay but without any attendance: not in `net`. */ unknown: number };
export function totalsOf(rows: PayRow[]): Totals {
  const paid = rows.filter((r) => r.pay);
  const sum = (of: (r: PayRow) => number) => paid.reduce((a, r) => a + of(r), 0);
  return {
    people: paid.length, total: sum((r) => r.pay!.total), advance: sum((r) => r.line!.advance), net: sum((r) => r.pay!.beforeFine === null ? 0 : r.pay!.beforeFine - (r.pay!.fine ?? 0)),
    noFine: paid.filter((r) => r.pay!.missing === 'fine').length, unknown: paid.filter((r) => r.pay!.missing === 'attendance').length,
  };
}

/** People with so many days off that the rule takes more off, unless somebody lets them off ("Miễn"). */
export const manyOff = (b: PayBook): Paid[] => b.rows.filter((r): r is Paid => r.line !== null && pay({ ...r.line, noExtra: false }, r.attendance, b.rule).extra > 0);
/** People with pay and no attendance at all, who may be paid for the whole month in one go. Not somebody who began or left inside it. */
export const wholeMonth = (b: PayBook): Paid[] => b.rows.filter((r): r is Paid => r.pay?.missing === 'attendance' && !r.partMonth);

export type Fund = { id: number; code: string; people: number; /** Not in `fund`: nobody knows their days yet. */ unknown: number; fund: number };
/** What each branch costs, the most first: pay by days with the bonus, less the fine. Advances, BHXH and transfers are not taken off: that money is paid out too. */
export function fundOf(b: PayBook): { branches: Fund[]; total: number } {
  const by = new Map<number, Fund>();
  const paid = b.rows.filter((r) => r.pay);
  for (const { branchId: id, branch: code, pay: p } of paid) {
    const f = by.get(id) ?? { id, code, people: 0, unknown: 0, fund: 0 };
    by.set(id, f);
    f.people++;
    if (p!.income === null) f.unknown++;
    else f.fund += p!.income - (p!.fine ?? 0);
  }
  const branches = [...by.values()].sort((x, y) => y.fund - x.fund || x.code.localeCompare(y.code));
  return { branches, total: branches.reduce((a, f) => a + f.fund, 0) };
}

/** What the box above the table says: one state, and what is left to do in it. Always about the whole company, as closing is. */
export type Next = {
  state: 'closed' | 'empty' | 'running' | 'todo' | 'ready';
  /** Has to be done before the month can be closed. */
  todo: { key: 'attendance' | 'upload' | 'fine'; text: string; why: string; people: PayRow[] }[];
  /** Good to know, stops nothing. */
  notes: { key: 'extra' | 'full' | 'copied' | 'noPay' | 'emptyDays'; text: string; people: PayRow[] }[];
};
export function nextOf(b: PayBook): Next {
  if (b.closed) return { state: 'closed', todo: [], notes: [] };
  const paid = b.rows.filter((r) => r.pay);
  if (!paid.length) return { state: 'empty', todo: [], notes: [] };
  const unknown = paid.filter((r) => r.pay!.missing === 'attendance');
  const late = paid.filter((r) => r.pay!.missing === 'fine');
  const noPay = b.rows.filter((r) => !r.pay);
  const copied = paid.filter((r) => r.copiedFrom);
  const none = b.rows.every((r) => !r.attendance);
  const many = manyOff(b);
  const free = many.filter((r) => r.line.noExtra).length;
  const full = copied.filter((r) => !r.attendance && r.line!.off === 0);
  const todo: Next['todo'] = [
    ...(late.length ? [{ key: 'fine' as const, text: `${late.length} người đi trễ chưa bị trừ tiền`, why: 'Vì chưa có mức phạt đi trễ.', people: [] }] : []),
    // Nobody at all: the attendance of this month is not in yet. Typing days for everybody would be the wrong advice.
    ...(unknown.length && none ? [{ key: 'upload' as const, text: `Chưa có chấm công tháng ${monthLabel(b.month)}`, why: 'Nên chưa tính được lương.', people: [] }] : []),
    ...(unknown.length && !none ? [{ key: 'attendance' as const, text: `${unknown.length} người không có chấm công`, why: 'Cần gõ số ngày nghỉ:', people: unknown }] : []),
  ];
  const from = [...new Set(copied.map((r) => r.copiedFrom!))].sort().at(-1);
  return {
    state: !b.over ? 'running' : todo.length ? 'todo' : 'ready',
    todo,
    notes: [
      ...(many.length ? [{ key: 'extra' as const, text: `${many.length} người nghỉ hơn ${days(b.rule.freeOff)} ngày: ${[many.length > free && `${many.length - free} người bị trừ thêm`, free && `${free} người được miễn`].filter(Boolean).join(', ')}.`, people: [] }] : []),
      ...(full.length ? [{ key: 'full' as const, text: `${full.length} người không có chấm công, tính đủ công như tháng trước:`, people: full }] : []),
      ...(copied.length ? [{ key: 'copied' as const, text: `${copied.length} người đang dùng lại mức lương tháng ${monthLabel(from!)}, chưa có tạm ứng, thưởng, BHXH của tháng này.`, people: [] }] : []),
      ...(noPay.length ? [{ key: 'noPay' as const, text: `${noPay.length} người chưa có lương, sẽ không nằm trong bảng:`, people: noPay }] : []),
      ...(b.emptyDays.length && !none ? [{ key: 'emptyDays' as const, text: `Chưa nhập chấm công ngày ${dayRanges(b.emptyDays)}. Đang tạm tính như đi làm đủ, nhập vào thì lương tự tính lại.`, people: [] }] : []),
    ],
  };
}

// ---------- the client's file ----------

/** Lines to save. `byFile`: days off, late and công as the file says; else as the attendance says, for everybody who has some. What the file has no column for stays as it is. */
export function linesOf(rows: (FileRow & { staffId: number })[], book: PayBook, byFile: boolean, absent: (keyof Line)[] = []): (Line & { staffId: number })[] {
  const by = new Map(book.rows.map((r) => [r.staffId, r]));
  return rows.map(({ staffId, line }) => {
    const now = by.get(staffId);
    return {
      staffId, ...line, stdDays: line.stdDays === book.rule.stdDays ? null : line.stdDays,
      ...(!byFile && now?.attendance && { off: null, late: null, work: null }),
      ...(now?.line && Object.fromEntries(absent.map((k) => [k, now.line![k]]))),
    };
  });
}

const FIELD: [keyof Line, string][] = [
  ...PARTS.map((p): [keyof Line, string] => [p, PART_LABEL[p]]), ['advance', 'Tạm ứng'], ['bonus', 'Thưởng / điều chỉnh'], ['insurance', 'BHXH'], ['transfer', 'Chuyển khoản'],
  ['off', 'Nghỉ không lương'], ['late', 'Số lần trễ'], ['work', 'Số ngày đi làm'], ['paidLeave', 'Nghỉ phép'], ['overtime', 'Làm thêm'], ['stdDays', 'Công chuẩn'], ['noExtra', 'Miễn trừ thêm'], ['title', 'Chức vụ'], ['note', 'Ghi chú'],
];
const said = (v: Line[keyof Line]) => (v === null ? 'theo app' : v === '' ? 'trống' : typeof v === 'boolean' ? (v ? 'có' : 'không') : typeof v === 'number' ? vnd(v) : v);
/** What a save would change: "Tạm ứng 3.000.000 → 2.000.000". Empty = nothing. */
export const changesOf = (old: Line, now: Line): string[] => FIELD.filter(([k]) => old[k] !== now[k]).map(([k, label]) => `${label} ${said(old[k])} → ${said(now[k])}`);

export const payOf = (line: Line, staffId: number, book: PayBook) => pay(line, book.rows.find((r) => r.staffId === staffId)?.attendance ?? null, book.rule);

/** People whose days off or late times in the file are not what the attendance says. Someone with công typed in the file is not compared. */
export function differs(rows: FileRow[], book: PayBook): number {
  const by = new Map(book.rows.map((r) => [r.staffId, r.attendance]));
  return rows.filter(({ staffId, line: l }) => {
    const a = staffId === null ? null : by.get(staffId);
    if (!a) return false;
    if (l.work !== null) return l.work !== (a.partMonth ? a.work : null);
    return (l.off !== null && l.off !== Math.max(0, a.off - l.paidLeave)) || (l.late !== null && l.late !== a.late);
  }).length;
}

// ---------- Excel ----------

type Ready = Paid & { pay: Pay };
const COLUMNS: [title: string, width: number, of: (r: Ready) => Cell][] = [
  ['Mã NV', 10, (r) => r.code], ['Họ tên', 26, (r) => r.name], ['Chức vụ', 14, (r) => r.line.title], ['Chi nhánh', 10, (r) => r.branch],
  ['Công chuẩn', 11, (r) => r.pay.std], ['Nghỉ phép có lương', 12, (r) => r.line.paidLeave], ['Nghỉ không lương', 12, (r) => r.pay.off], ['Làm thêm (ngày)', 12, (r) => r.line.overtime],
  // Someone who began in the middle of the month: written as công, so the file says the same when it is read again.
  ['Công nhập tay', 12, (r) => r.line.work ?? (r.attendance?.partMonth && r.line.off === null ? r.pay.days : null)], ['Miễn x1,5', 10, (r) => (r.line.noExtra ? 'x' : null)],
  ...PARTS.map((p): [string, number, (r: PayRow & { line: Line }) => Cell] => [PART_LABEL[p], 13, (r) => r.line[p]]),
  ['Thưởng / điều chỉnh', 13, (r) => r.line.bonus], ['BHXH', 12, (r) => r.line.insurance], ['Tạm ứng', 13, (r) => r.line.advance], ['Lương chuyển khoản', 13, (r) => r.line.transfer],
  ['Số lần đi trễ', 10, (r) => r.pay.late], ['Ngày trừ thêm', 10, (r) => r.pay.extra], ['Ngày làm thực tế', 11, (r) => r.pay.days], ['Tổng thu nhập', 14, (r) => r.pay.total], ['Thu nhập theo công', 14, (r) => r.pay.income],
  ['Phạt đi trễ', 12, (r) => r.pay.fine ?? 'chưa có mức phạt'], ['THỰC NHẬN', 14, (r) => r.pay.net ?? (r.pay.missing === 'fine' ? 'chưa trừ phạt trễ' : 'chưa có chấm công')], ['Ghi chú', 30, (r) => r.line.note],
];
/** The columns the client adds up for each branch. */
const SUMMED = new Set(['Thưởng / điều chỉnh', 'BHXH', 'Tạm ứng', 'Lương chuyển khoản', 'Số lần đi trễ', 'Tổng thu nhập', 'Thu nhập theo công', 'Phạt đi trễ', 'THỰC NHẬN']);
/** "Tổng CN01" stands in the column of the codes, as in the client's table: reading the file again skips it. A sum with somebody missing in it is no sum. */
const sumRow = (title: string, of: Ready[]): Cell[] => COLUMNS.map(([name, , value], i) => {
  if (!i) return { bold: title };
  if (!SUMMED.has(name)) return null;
  const all = of.map(value);
  return { bold: all.every((v) => typeof v === 'number') ? all.reduce((a, v) => a + v, 0) : 'chưa đủ số' };
});
export function paySheets(book: PayBook, rows: PayRow[], where: string): SheetData[] {
  const paid = rows.filter((r): r is Ready => r.pay !== null);
  const branches = [...new Set(paid.map((r) => r.branch))];
  return [{
    name: 'Bảng lương', widths: COLUMNS.map((c) => c[1]),
    rows: [
      [{ bold: `BẢNG LƯƠNG THÁNG ${monthLabel(book.month)}, ${where}` }],
      [book.closed ? `Đã chốt. ${ruleText(book.rule)}` : `Chưa chốt, số có thể còn đổi. ${ruleText(book.rule)}`],
      [],
      COLUMNS.map(([bold]): Cell => ({ bold })),
      ...branches.flatMap((b) => {
        const here = paid.filter((r) => r.branch === b);
        return [...here.map((r) => COLUMNS.map(([, , of]) => of(r))), sumRow(`Tổng ${b}`, here)];
      }),
      ...(branches.length > 1 ? [sumRow(`Tổng ${branches.length} chi nhánh`, paid)] : []),
    ],
  }];
}
/** `noFine` false: leave out that there is no fine yet, where the page says so already. */
export const ruleText = (r: Rule, noFine = true) =>
  `Một tháng tính ${r.stdDays} ngày công. Nghỉ hơn ${vnNumber(r.freeOff)} ngày thì mỗi ngày nghỉ trừ ${days(r.factor)} ngày lương.${r.lateFine !== null ? ` Phạt trễ ${vnd(r.lateFine)} đ một lần.` : noFine ? ' Chưa có mức phạt đi trễ.' : ''}`;
