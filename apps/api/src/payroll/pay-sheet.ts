// Reads the client's "Bảng lương" (one row per person) out of an .xlsx. No database here, and the file is not kept.
// Only what a person typed there is taken; what Excel calculated is calculated again by calc.ts.
import readWorkbook, { type CellValue } from 'read-excel-file/node';
import { cellText } from '../ingest/xlsx.js';
import { markKey } from '../ingest/month-grid.js';
import { UploadFormatError } from '../ingest/parse.js';
import { PARTS } from './calc.js';
import { LABELS, LIMITS, type Line } from './input.js';

export type SheetRow = { /** Row number in Excel. */ row: number; code: string; name: string | null; branch: string; line: Line };
export type PaySheet = {
  sheet: string;
  /** YYYY-MM from the title. */
  month: string | null;
  rows: SheetRow[];
  /** Columns the app knows and did not find: they count as 0. */
  missing: string[];
  /** Every value this file has no column for: what is saved already stays. */
  absent: (keyof Line)[];
  /** Plain sentences: a cell that is not a number, a total that does not add up. */
  problems: string[];
};

type Column = keyof Line | 'code' | 'name' | 'branch' | 'total';
/** How the title of a column begins. The first one that fits; a column is used once. */
const TITLES: [Column, ...string[]][] = [
  ['code', 'mã nv', 'mã nhân viên', 'mã'], ['name', 'họ'], ['title', 'chức vụ'], ['branch', 'chi nhánh', 'cửa hàng', 'vị trí làm việc'],
  ['stdDays', 'công chuẩn'], ['paidLeave', 'nghỉ phép'], ['off', 'nghỉ không lương'], ['overtime', 'làm thêm'], ['work', 'công nhập tay'], ['noExtra', 'miễn'],
  ['base', 'lương cơ bản'], ['duty', 'trách nhiệm'], ['diligence', 'chuyên cần'], ['allowance', 'phụ cấp'], ['dinner', 'cơm tối'], ['lunch', 'cơm trưa'], ['stay', 'ngoại trú'], ['manager', 'bồi dưỡng q'],
  ['bonus', 'thưởng'], ['insurance', 'bhxh'], ['advance', 'tạm ứng'], ['transfer', 'lương chuyển khoản', 'chuyển khoản'], ['late', 'số lần'], ['total', 'tổng thu nhập'], ['note', 'ghi chú'],
];
const MONEY = [...PARTS, 'bonus', 'insurance', 'advance', 'transfer'] as const;
const DAYS = ['paidLeave', 'overtime'] as const;
const HEADER_SEARCH_ROWS = 15;
/** As in the staff list. */
const MAX_CODE = 30;
const low = (t: string) => t.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/** Every pay table in the workbook. */
export async function readPaySheets(bytes: Buffer): Promise<PaySheet[]> {
  let sheets: { sheet: string; data: (CellValue | null)[][] }[];
  try {
    sheets = await readWorkbook(bytes);
  } catch {
    throw new UploadFormatError('Không đọc được file này. Hãy chọn file Excel (.xlsx).');
  }
  return sheets.map((s) => paySheetOf(s.sheet, s.data.map((r) => r.map(cellText)))).filter((s) => s !== null);
}

/** null when no row has both "Mã …" and "Lương cơ bản". */
export function paySheetOf(sheet: string, table: string[][]): PaySheet | null {
  for (let r = 0; r < Math.min(table.length, HEADER_SEARCH_ROWS); r++) {
    const titles = table[r].map(low);
    const at = new Map<Column, number>();
    for (const [key, ...starts] of TITLES) {
      const used = new Set(at.values());
      for (const s of starts) {
        const i = titles.findIndex((t, n) => !used.has(n) && t.startsWith(s));
        if (i >= 0) { at.set(key, i); break; }
      }
    }
    if (!at.has('code') || !at.has('base')) continue;
    return { sheet, month: titleMonth(table.slice(0, r)), ...rowsOf(table, r + 1, at) };
  }
  return null;
}

function rowsOf(table: string[][], start: number, at: Map<Column, number>) {
  const rows: SheetRow[] = [];
  const problems: string[] = [];
  const seen = new Map<string, number>();
  for (let i = start; i < table.length; i++) {
    const cell = (k: Column) => (at.has(k) ? (table[i][at.get(k)!] ?? '').normalize('NFC') : '');
    const code = /^[a-z]{1,5}\s+\d+$/i.test(cell('code')) && !/^(tong|cong)/i.test(cell('code')) ? cell('code').replace(/\s/g, '') : cell('code'); // "NV 047"
    if (!code || /\s/.test(code) || code.length > MAX_CODE) {
      // An empty row, "Tổng 394 NCT" or a heading. With a pay of its own it is a person nobody may lose silently.
      const who = [code, cell('name')].filter(Boolean).join(' ');
      if (who && !/tổng|cộng/i.test(who) && numberOf(cell('base'))) problems.push(`Dòng ${i + 1} (${who.slice(0, 40)}): không có mã nhân viên nên không được đọc.`);
      continue;
    }
    const where = `Dòng ${i + 1} (${code})`;
    const key = code.toUpperCase();
    if (seen.has(key)) {
      problems.push(`${where}: mã này đã có ở dòng ${seen.get(key)}, dòng sau không được đọc.`);
      continue;
    }
    seen.set(key, i + 1);
    const read = (k: keyof typeof LABELS, whole: boolean): number | null => {
      const n = numberOf(cell(k));
      if (n === null) return null;
      const value = n === undefined ? NaN : whole ? Math.round(n) : Math.round(n * 100) / 100;
      const [min, max] = LIMITS[k];
      if (value >= min && value <= max) return value;
      problems.push(`${where}: không dùng được "${cell(k).slice(0, 30)}" ở cột ${LABELS[k]}, tạm để trống.`);
      return null;
    };
    const line = {
      title: cell('title'), note: cell('note'), noExtra: low(cell('noExtra')) !== '' && !['0', '-', 'không'].includes(low(cell('noExtra'))),
      ...Object.fromEntries(MONEY.map((k) => [k, read(k, true) ?? 0])), ...Object.fromEntries(DAYS.map((k) => [k, read(k, false) ?? 0])),
      stdDays: read('stdDays', true), off: read('off', false), late: read('late', true), work: read('work', false),
    } as Line;
    const total = numberOf(cell('total'));
    const sum = PARTS.reduce((a, p) => a + line[p], 0);
    if (typeof total === 'number' && Math.abs(total - sum) >= 1) problems.push(`${where}: các khoản cộng lại là ${vnd(sum)}, file ghi tổng ${vnd(total)}.`);
    rows.push({ row: i + 1, code, name: cell('name') || null, branch: cell('branch'), line });
  }
  const missing = [...MONEY, ...DAYS].filter((k) => !at.has(k)).map((k) => LABELS[k]);
  const absent = TITLES.map(([k]) => k).filter((k): k is keyof Line => !at.has(k) && k !== 'code' && k !== 'name' && k !== 'branch' && k !== 'total');
  return { rows, problems, missing, absent };
}

const vnd = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '.');

/** null = empty, undefined = not a number. "5.310.000" and "5,310,000" are typed with thousands; "0,5" and "0.5" with a decimal. */
export function numberOf(text: string): number | null | undefined {
  const t = text.replace(/[\sđ₫]/gi, '');
  if (t === '' || t === '-' || t === '–') return null;
  const plain = /^-?\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(t) ? t.replace(/[.,]/g, '') : t.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(plain) ? Number(plain) : undefined;
}

function titleMonth(rows: string[][]): string | null {
  for (const text of rows.flat()) {
    const m = /tháng\s*(\d{1,2})\s*(?:[/.-]|năm)\s*(\d{4})/i.exec(text.normalize('NFC'));
    if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

/** How a branch in the file is compared with our codes. */
export { markKey as branchKey };
