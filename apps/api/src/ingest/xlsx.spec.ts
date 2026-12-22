import { readFileSync } from 'node:fs';
import { generate, toCsv } from '@hoanggia/seed/generate';
import { checkRows, DEFAULT_MAPPING, parseCsv, UploadFormatError, type Lookup } from './parse.js';
import { parseUpload } from './xlsx.js';

const fixture = (name: string) => readFileSync(new URL(`../../test/fixtures/${name}`, import.meta.url));
const lookup: Lookup = {
  staff: new Map([
    ['NV001', { id: 1, branchId: 10 }],
    ['NV002', { id: 2, branchId: 20 }],
  ]),
  branches: new Map([
    ['CN01', 10],
    ['CN02', 20],
  ]),
};

describe('parseUpload: .xlsx', () => {
  it('date cells keep the clock time shown in Excel; only the first sheet is read', async () => {
    const { headers, records } = await parseUpload(fixture('date-cells.xlsx'));
    expect(headers).toEqual(['staff_code', 'branch_code', 'punch_time', 'type']);
    expect(records).toHaveLength(5);
    expect(records.slice(0, 2).map((r) => r.punch_time)).toEqual(['2026-12-07 07:29:59', '2026-12-07 17:45:01']);
  });

  it('gives the same punches and the same errors as the same rows in a CSV', async () => {
    const csv = [
      'staff_code,branch_code,punch_time,type',
      'NV001,CN01,2026-12-07 07:29:59,in',
      'NV001,CN01,2026-12-07 17:45:01,out',
      'NV999,CN01,2026-12-07 07:00:00,in',
      'NV002,CN02,không rõ,in',
      'NV001,CN01,2026-12-07 07:29:59,in',
    ].join('\n');
    const x = checkRows((await parseUpload(fixture('date-cells.xlsx'))).records, DEFAULT_MAPPING, lookup);
    expect(x).toEqual(checkRows((await parseUpload(Buffer.from(csv))).records, DEFAULT_MAPPING, lookup));
    expect(x.good).toHaveLength(2);
    expect(x.bad.map((b) => b.reason)).toEqual(['unknown_staff', 'bad_time', 'duplicate']);
  });

  it('skips title rows and empty rows, numbers a repeated header, turns numbers into text', async () => {
    const { headers, records } = await parseUpload(fixture('vietnamese-title.xlsx'));
    expect(headers).toEqual(['Mã NV', 'Họ tên', 'Thời gian', 'Loại', 'Ghi chú', 'Ghi chú (2)']);
    expect(records).toHaveLength(3);
    expect(records[0]).toMatchObject({ 'Mã NV': 'NV001', 'Ghi chú': '12', 'Ghi chú (2)': 'x' });
    const mapping = { staff_code: 'Mã NV', branch_code: undefined, punch_time: 'Thời gian', type: 'Loại' };
    const { good, bad } = checkRows(records, mapping, lookup);
    expect(good.map((g) => [g.punchAt.toISOString(), g.type])).toEqual([
      ['2026-12-21T00:05:00.000Z', 'in'],
      ['2026-12-21T10:40:00.000Z', 'out'],
    ]);
    expect(bad.map((b) => b.reason)).toEqual(['unknown_staff']);
  });
});

describe('parseUpload: other files', () => {
  it('still reads CSV exactly as before', async () => {
    const csv = Buffer.from(toCsv(generate({ seed: 42, from: '2026-12-07', days: 3, badRate: 0.05, daysOff: [] }).rows));
    expect(await parseUpload(csv)).toEqual(parseCsv(csv));
  });

  it.each([
    ['old .xls or password', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), /\.xls/],
    ['a web page saved as .xls', Buffer.from('\uFEFF\n<html><table></table></html>'), /trang web/],
    ['a cut .xlsx', fixture('date-cells.xlsx').subarray(0, 1500), /Không đọc được/],
    ['an .xlsx with no rows', fixture('empty.xlsx'), /không có dữ liệu/],
    ['an empty file', Buffer.alloc(0), /trống/],
  ])('%s → a clear message', async (_name, bytes, text) => {
    const err = await parseUpload(bytes).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UploadFormatError);
    expect((err as Error).message).toMatch(text);
  });
});
