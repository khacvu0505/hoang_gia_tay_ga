// Reads a bảng công tháng (one row per person, one column per day) out of an .xlsx. No database here.
// See plans/2026-12-25-month-grid-upload.md
import readWorkbook, { type CellValue } from 'read-excel-file/node';
import { cellText } from './xlsx.js';
import { UploadFormatError } from './parse.js';

/** What one cell says. `text`: a branch or a mark nobody explained yet. `left`: "NV", the person has left the company. */
export type Cell = { day: number } & ({ kind: 'full'; lateAt?: string } | { kind: 'half' } | { kind: 'off' } | { kind: 'left' } | { kind: 'text'; text: string });
export type GridRow = {
  /** Row number in Excel. */
  row: number;
  /** null: no code ("Chưa có mã"). */
  code: string | null;
  name: string | null;
  branch: string;
  note: string | null;
  cells: Cell[]; // only the filled ones, by day
};
export type Grid = {
  sheet: string;
  /** YYYY-MM from the title. null = no title, or it does not fit the weekdays. */
  month: string | null;
  weekdays: string[] | null;
  days: number;
  rows: GridRow[];
};

const MIN_DAYS = 28;
const HEADER_SEARCH_ROWS = 15;
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** How a code, branch or mark is compared: one space, capital letters. */
export const markKey = (text: string) => text.normalize('NFC').trim().replace(/\s+/g, ' ').toUpperCase();
const low = (text: string) => text.normalize('NFC').trim().toLowerCase();

/** Every month grid in the workbook. Empty = this is another kind of file. */
export async function readGrids(bytes: Buffer): Promise<Grid[]> {
  let sheets: { sheet: string; data: (CellValue | null)[][] }[];
  try {
    sheets = await readWorkbook(bytes);
  } catch {
    throw new UploadFormatError('Không đọc được file Excel này. File có thể bị hỏng hoặc không phải .xlsx.');
  }
  return sheets.map((s) => gridOf(s.sheet, s.data.map((r) => r.map(cellText)))).filter((g) => g !== null);
}

/** null when the sheet has no row 1, 2, 3 … 28+ with a "Mã …" column before it. */
export function gridOf(sheet: string, table: string[][]): Grid | null {
  for (let r = 0; r < Math.min(table.length, HEADER_SEARCH_ROWS); r++) {
    const first = table[r].indexOf('1');
    if (first < 1) continue;
    let days = 1;
    while (table[r][first + days] === String(days + 1)) days++;
    if (days < MIN_DAYS || days > 31) continue;

    // Titles sit in the row of the numbers or up to two rows above (merged cells keep their text in the top one).
    const titles = [r, r - 1, r - 2].filter((i) => i >= 0).map((i) => table[i]);
    const column = (from: number, to: number, ...starts: string[]) => {
      for (let c = from; c < to; c++) if (titles.some((t) => starts.some((s) => low(t[c] ?? '').startsWith(s)))) return c;
      return -1;
    };
    const code = column(0, first, 'mã');
    if (code < 0) return null;
    const branch = column(0, first, 'chi nhánh', 'cửa hàng');
    const name = column(0, first, 'họ', 'tên');
    const note = column(first + days, Math.max(...table.map((x) => x.length)), 'ghi chú');

    const weekdays = [r - 1, r + 1]
      .map((i) => (table[i] ?? []).slice(first, first + days).map(markKey))
      .find((w) => w.length === days && w.every((x) => WEEKDAYS.includes(x)));
    const start = weekdays && table[r + 1]?.[first] !== undefined && WEEKDAYS.includes(markKey(table[r + 1][first])) ? r + 2 : r + 1;

    const rows: GridRow[] = [];
    for (let i = start; i < table.length; i++) {
      const t = table[i];
      if (t.slice(0, first).some((x) => low(x).startsWith('tổng'))) continue;
      const cells = Array.from({ length: days }, (_, d) => cellOf(d + 1, t[first + d] ?? '')).filter((c) => c !== null);
      if (cells.every((c) => c.kind === 'left')) continue; // nothing to count: an empty row, a heading, or someone who left before this month
      const text = (t[code] ?? '').normalize('NFC');
      rows.push({
        row: i + 1,
        code: text && !/\s/.test(text) ? text : null,
        name: (name >= 0 && t[name]) || null,
        branch: branch >= 0 ? (t[branch] ?? '') : '',
        note: (note >= 0 && t[note]) || null,
        cells,
      });
    }
    const title = titleMonth(table.slice(0, r));
    return { sheet, month: title && fits(title, days, weekdays ?? null, rows) ? title : null, weekdays: weekdays ?? null, days, rows };
  }
  return null;
}

function cellOf(day: number, text: string): Cell | null {
  const t = markKey(text);
  if (t === '') return null;
  if (t === '1') return { day, kind: 'full' };
  if (t === '0.5' || t === '0,5') return { day, kind: 'half' };
  if (t === 'OFF') return { day, kind: 'off' };
  if (t === 'NV') return { day, kind: 'left' };
  const time = /^(\d{1,2})[:H](\d{2})(?::\d{2})?$/.exec(t);
  if (time && +time[1] < 24 && +time[2] < 60) return { day, kind: 'full', lateAt: `${time[1].padStart(2, '0')}:${time[2]}` };
  return { day, kind: 'text', text: text.normalize('NFC').trim() };
}

/** "CHẤM CÔNG THÁNG 10/2026" → 2026-10. */
function titleMonth(rows: string[][]): string | null {
  for (const text of rows.flat()) {
    const m = /tháng\s*(\d{1,2})\s*(?:[/.-]|năm)\s*(\d{4})/i.exec(text.normalize('NFC'));
    if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

export const daysIn = (month: string) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();

/** Can this sheet be that month? The weekdays must be right, and no mark may be on a day the month does not have. */
export function fits(month: string, days: number, weekdays: string[] | null, rows: GridRow[]): boolean {
  const n = daysIn(month);
  if (days < n || rows.some((r) => r.cells.some((c) => c.day > n))) return false;
  return !weekdays || weekdays.slice(0, n).every((w, i) => w === WEEKDAYS[new Date(`${month}-${String(i + 1).padStart(2, '0')}T00:00:00Z`).getUTCDay()]);
}
