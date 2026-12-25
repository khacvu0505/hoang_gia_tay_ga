// Reads an uploaded table file (.xlsx or .csv) into headers + text records. No database here.
import { readSheet, type CellValue } from 'read-excel-file/node';
import { MAX_ROWS, parseCsv, UploadFormatError, type ParsedFile, type RawRecord } from './parse.js';

const HEADER_SEARCH_ROWS = 10;
const HEADER_MIN_CELLS = 3; // staff code + time + type

const startsWith = (b: Buffer, ...sig: number[]) => sig.every((v, i) => b[i] === v);

/**
 * The first bytes decide the type, not the file name: people rename files, and some attendance
 * software saves a web page (HTML) as ".xls".
 */
export async function parseUpload(bytes: Buffer): Promise<ParsedFile> {
  if (startsWith(bytes, 0x50, 0x4b, 0x03, 0x04)) return parseXlsx(bytes); // a zip, which is what .xlsx is
  if (startsWith(bytes, 0xd0, 0xcf, 0x11, 0xe0)) {
    // Old .xls, and also .xlsx files locked with a password.
    throw new UploadFormatError('File Excel cũ (.xls) hoặc có mật khẩu. Hãy mở bằng Excel, bỏ mật khẩu nếu có, rồi lưu lại thành .xlsx.');
  }
  if (/^\uFEFF?\s*</.test(bytes.subarray(0, 200).toString('utf8'))) {
    throw new UploadFormatError('File này là trang web lưu dưới tên Excel. Hãy mở bằng Excel rồi lưu lại thành .xlsx.');
  }
  return parseCsv(bytes);
}

/** First sheet of an .xlsx → the same shape as parseCsv. Row numbers skip empty rows and everything above the header. */
export async function parseXlsx(bytes: Buffer): Promise<ParsedFile> {
  let sheet: (CellValue | null)[][];
  try {
    sheet = await readSheet(bytes);
  } catch {
    throw new UploadFormatError('Không đọc được file Excel này. File có thể bị hỏng hoặc không phải .xlsx.');
  }
  const rows = sheet.map((r) => r.map(cellText)).filter((r) => r.some((c) => c !== ''));
  if (rows.length === 0) throw new UploadFormatError('File không có dữ liệu ở trang tính (sheet) đầu tiên.');

  // A company name or report title often sits above the table.
  const found = rows.slice(0, HEADER_SEARCH_ROWS).findIndex((r) => r.filter((c) => c !== '').length >= HEADER_MIN_CELLS);
  const headerAt = Math.max(found, 0);
  const body = rows.slice(headerAt + 1);
  if (body.length > MAX_ROWS) throw new UploadFormatError(`File có quá nhiều dòng (${body.length}). Tối đa ${MAX_ROWS}.`);

  const columns = headerNames(rows[headerAt]);
  const records = body.map((r) => {
    const rec: RawRecord = {};
    for (const { name, index } of columns) rec[name] = r[index] ?? '';
    return rec;
  });
  return { headers: columns.map((c) => c.name), records };
}

/** Columns with a title. A repeated title gets a number, so one column cannot hide another. */
function headerNames(row: string[]): { name: string; index: number }[] {
  const used = new Set<string>();
  const out: { name: string; index: number }[] = [];
  row.forEach((title, index) => {
    if (title === '') return;
    let name = title;
    for (let n = 2; used.has(name); n++) name = `${title} (${n})`;
    used.add(name);
    out.push({ name, index });
  });
  return out;
}

/** Excel dates have no time zone: the reader returns the clock time on screen as if it were UTC, so UTC is read back. */
export function cellText(v: CellValue | null): string {
  if (v === null) return '';
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return '';
    const text = new Date(Math.round(v.getTime() / 1000) * 1000).toISOString();
    return v.getUTCFullYear() < 1901 ? text.slice(11, 19) : `${text.slice(0, 10)} ${text.slice(11, 19)}`; // before 1901 = a time with no date
  }
  return String(v).trim();
}
