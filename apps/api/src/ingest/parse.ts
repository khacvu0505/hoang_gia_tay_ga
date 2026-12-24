// CSV parsing and row checks for attendance uploads. No database here. Excel files: xlsx.ts.
import { parse } from 'csv-parse/sync';

export const FIELDS = ['staff_code', 'branch_code', 'punch_time', 'type'] as const;
export type Field = (typeof FIELDS)[number];

/** Which column header holds each field. branch_code may be left out (staff home branch is used). */
export type Mapping = Record<Field, string | undefined>;
export const DEFAULT_MAPPING: Mapping = {
  staff_code: 'staff_code',
  branch_code: 'branch_code',
  punch_time: 'punch_time',
  type: 'type',
};
const REQUIRED: Field[] = ['staff_code', 'punch_time', 'type'];

export type ErrorReason = 'missing_field' | 'unknown_staff' | 'unknown_branch' | 'bad_time' | 'bad_type' | 'duplicate' | 'other_branch';

export type RawRecord = Record<string, string>;
export type GoodPunch = { rowNo: number; staffId: number; branchId: number; punchAt: Date; type: 'in' | 'out' };
export type BadRow = { rowNo: number; reason: ErrorReason; payload: RawRecord };

/** What every file reader returns: all values are text, keyed by header. */
export type ParsedFile = { headers: string[]; records: RawRecord[] };

export class UploadFormatError extends Error {}

export const MAX_ROWS = 50_000;

/**
 * CSV text → records keyed by header. Handles a UTF-8 BOM (Excel), CRLF, quotes, and "," or ";".
 * Row numbers are 1-based and do not count the header.
 */
export function parseCsv(input: Buffer | string): ParsedFile {
  let headers: string[] = [];
  let records: RawRecord[];
  try {
    records = parse(input, {
      bom: true,
      delimiter: [',', ';'],
      trim: true,
      skip_empty_lines: true,
      relax_column_count: true,
      columns: (h: string[]) => (headers = h.map((x) => x.trim())),
    }) as RawRecord[];
  } catch (e) {
    throw new UploadFormatError(`Không đọc được file CSV: ${(e as Error).message}`);
  }
  if (headers.length === 0) throw new UploadFormatError('File trống.');
  if (records.length > MAX_ROWS) throw new UploadFormatError(`File có quá nhiều dòng (${records.length}). Tối đa ${MAX_ROWS}.`);
  return { headers, records };
}

/** Checks the mapping against the file headers. Returns the missing ones (empty = OK). */
export function missingColumns(headers: string[], mapping: Mapping): string[] {
  const out: string[] = [];
  for (const f of FIELDS) {
    const col = mapping[f];
    if (!col) {
      if (REQUIRED.includes(f)) out.push(f);
    } else if (!headers.includes(col)) out.push(`${f} → "${col}"`);
  }
  return out;
}

const VN_OFFSET_HOURS = 7; // Asia/Ho_Chi_Minh, no daylight saving.
const ISO_RE = /^(?<y>\d{4})-(?<mo>\d{2})-(?<d>\d{2})[ T](?<h>\d{1,2})[:hH](?<mi>\d{2})(?::(?<s>\d{2}))?$/;
const VN_RE = /^(?<d>\d{1,2})\/(?<mo>\d{1,2})\/(?<y>\d{4}) +(?<h>\d{1,2})[:hH](?<mi>\d{2})(?::(?<s>\d{2}))?$/;

/**
 * "YYYY-MM-DD H:mm[:ss]" or "DD/MM/YYYY H:mm[:ss]" (always day first) in Vietnam time → a real instant. 7h30 = 7:30.
 * null if the text or the date is not valid.
 */
export function parseLocalTime(text: string): Date | null {
  const t = text.trim();
  const g = (ISO_RE.exec(t) ?? VN_RE.exec(t))?.groups;
  if (!g) return null;
  const [y, mo, d, h, mi, s] = [g.y, g.mo, g.d, g.h, g.mi, g.s ?? 0].map(Number);
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || s > 59) return null;
  // Reject days that roll over (2026-02-31 → March).
  if (new Date(Date.UTC(y, mo - 1, d)).getUTCDate() !== d) return null;
  return new Date(Date.UTC(y, mo - 1, d, h - VN_OFFSET_HOURS, mi, s));
}

/** Accepted words for in / out, lower case. */
const TYPE_WORDS = new Map<string, 'in' | 'out'>([
  ['in', 'in'],
  ['out', 'out'],
  ['vào', 'in'],
  ['vao', 'in'],
  ['ra', 'out'],
]);

/** How a word of the Vào / Ra column is compared and stored. */
export const wordKey = (text: string) => text.trim().normalize('NFC').toLowerCase();

export type Lookup = {
  staff: Map<string, { id: number; branchId: number }>;
  branches: Map<string, number>;
  /** Words someone explained on Cần xử lý, by wordKey. */
  words?: Map<string, 'in' | 'out'>;
};

/**
 * Sorts each record into a good punch or a bad row. Checks run in this order and the first failure wins:
 * missing_field → unknown_staff → unknown_branch → bad_time → bad_type → duplicate (same staff + same second, within this file).
 * Duplicates against punches already in the database are found later, at insert time.
 */
export function checkRows(records: RawRecord[], mapping: Mapping, lookup: Lookup) {
  const good: GoodPunch[] = [];
  const bad: BadRow[] = [];
  const seen = new Set<string>();
  const get = (r: RawRecord, f: Field) => {
    const col = mapping[f];
    return col ? (r[col] ?? '').trim() : '';
  };

  records.forEach((payload, i) => {
    const rowNo = i + 1;
    const fail = (reason: ErrorReason) => bad.push({ rowNo, reason, payload });

    const staffCode = get(payload, 'staff_code');
    const timeText = get(payload, 'punch_time');
    const typeText = wordKey(get(payload, 'type'));
    if (!staffCode || !timeText || !typeText) return fail('missing_field');

    const staff = lookup.staff.get(staffCode);
    if (!staff) return fail('unknown_staff');

    // The branch where the punch happened. Empty → the staff's home branch.
    const branchCode = get(payload, 'branch_code');
    const branchId = branchCode ? lookup.branches.get(branchCode) : staff.branchId;
    if (branchId === undefined) return fail('unknown_branch');

    const punchAt = parseLocalTime(timeText);
    if (!punchAt) return fail('bad_time');

    const type = TYPE_WORDS.get(typeText) ?? lookup.words?.get(typeText);
    if (!type) return fail('bad_type');

    const key = `${staff.id}|${punchAt.getTime()}`;
    if (seen.has(key)) return fail('duplicate');
    seen.add(key);

    good.push({ rowNo, staffId: staff.id, branchId, punchAt, type });
  });

  return { good, bad };
}

/**
 * For a file sent by one store: rows of another store are not that store's to add. They move to `bad` as other_branch.
 * A row counts as another store's when its branch (or, without one, the person's home branch) is known and is not this one.
 */
export function keepStore(checked: { good: GoodPunch[]; bad: BadRow[] }, records: RawRecord[], mapping: Mapping, lookup: Lookup, store: number) {
  const col = mapping.branch_code;
  const elsewhere = (r: RawRecord) => {
    const id = col ? lookup.branches.get((r[col] ?? '').trim()) : undefined;
    return id !== undefined && id !== store;
  };
  const other = (rowNo: number): BadRow => ({ rowNo, reason: 'other_branch', payload: records[rowNo - 1] });
  return {
    good: checked.good.filter((p) => p.branchId === store),
    bad: [...checked.good.filter((p) => p.branchId !== store).map((p) => other(p.rowNo)), ...checked.bad.map((b) => (elsewhere(b.payload) ? other(b.rowNo) : b))],
  };
}
