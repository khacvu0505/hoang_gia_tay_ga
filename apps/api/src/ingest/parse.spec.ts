import { generate, toCsv } from '@hoanggia/seed/generate';
import { checkRows, DEFAULT_MAPPING, missingColumns, parseCsv, parseLocalTime, UploadFormatError, type Lookup } from './parse.js';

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

describe('parseLocalTime (Vietnam time → instant)', () => {
  it('reads 07:30 in Vietnam as 00:30 UTC', () => {
    expect(parseLocalTime('2026-12-07 07:30:00')?.toISOString()).toBe('2026-12-07T00:30:00.000Z');
  });
  it('early morning falls on the previous UTC day', () => {
    expect(parseLocalTime('2026-12-07 05:00')?.toISOString()).toBe('2026-12-06T22:00:00.000Z');
  });
  it('accepts a T between date and time, and no seconds', () => {
    expect(parseLocalTime('2026-12-07T17:45')?.toISOString()).toBe('2026-12-07T10:45:00.000Z');
  });
  it('reads 7h30 and one-digit hours', () => {
    for (const t of ['2026-12-07 7h30', '07/12/2026 7h30', '7/12/2026 7H30', '2026-12-07 7:30']) expect(parseLocalTime(t)).toEqual(new Date('2026-12-07T00:30:00Z'));
    expect(parseLocalTime('07/12/2026 25h61')).toBeNull();
    expect(parseLocalTime('07/12/2026')).toBeNull();
  });
  it('reads Vietnamese dates, always day first', () => {
    expect(parseLocalTime('07/12/2026 7:30')?.toISOString()).toBe('2026-12-07T00:30:00.000Z');
    expect(parseLocalTime('7/12/2026 17:45:09')?.toISOString()).toBe('2026-12-07T10:45:09.000Z');
  });
  it.each(['12/22/2026 07:30', '31/02/2026 08:00', '07/12/2026', '2026-12-07 25:61:00', '2026-02-31 08:00:00', '2026-13-01 08:00', '07/12/2026 25h61', 'không rõ', ''])(
    'rejects %j',
    (t) => expect(parseLocalTime(t)).toBeNull(),
  );
});

describe('parseCsv', () => {
  it('handles BOM, CRLF, quotes and ";"', () => {
    const { headers, records } = parseCsv('﻿staff_code;punch_time;type\r\n"NV001";2026-12-07 07:00:00;in\r\n\r\n');
    expect(headers).toEqual(['staff_code', 'punch_time', 'type']);
    expect(records).toEqual([{ staff_code: 'NV001', punch_time: '2026-12-07 07:00:00', type: 'in' }]);
  });
  it('fails clearly on an empty file', () => {
    expect(() => parseCsv('')).toThrow(UploadFormatError);
  });
  it('reports missing columns, but branch_code is optional', () => {
    expect(missingColumns(['staff_code', 'punch_time'], DEFAULT_MAPPING)).toEqual(['branch_code → "branch_code"', 'type → "type"']);
    expect(missingColumns(['staff_code', 'punch_time', 'type'], { ...DEFAULT_MAPPING, branch_code: undefined })).toEqual([]);
  });
});

describe('checkRows: each error reason', () => {
  const row = (r: Partial<Record<string, string>>) => ({
    staff_code: 'NV001',
    branch_code: 'CN01',
    punch_time: '2026-12-07 07:20:00',
    type: 'in',
    ...r,
  }) as Record<string, string>;

  it.each([
    ['missing_field', row({ staff_code: '' })],
    ['missing_field', row({ punch_time: ' ' })],
    ['unknown_staff', row({ staff_code: 'NV999' })],
    ['unknown_branch', row({ branch_code: 'CN99' })],
    ['bad_time', row({ punch_time: '2026-12-07 25:61:00' })],
    ['bad_type', row({ type: 'IN1' })],
  ])('%s', (reason, r) => {
    const { good, bad } = checkRows([r], DEFAULT_MAPPING, lookup);
    expect(good).toEqual([]);
    expect(bad).toEqual([{ rowNo: 1, reason, payload: r }]);
  });

  it('second copy of the same staff + second is a duplicate', () => {
    const { good, bad } = checkRows([row({}), row({ type: 'out' })], DEFAULT_MAPPING, lookup);
    expect(good.map((g) => g.rowNo)).toEqual([1]);
    expect(bad).toMatchObject([{ rowNo: 2, reason: 'duplicate' }]);
  });

  it('a good row: type is case-free, empty branch uses the home branch', () => {
    const { good } = checkRows([row({ type: ' OUT ', branch_code: '', staff_code: 'NV002' })], DEFAULT_MAPPING, lookup);
    expect(good).toEqual([{ rowNo: 1, staffId: 2, branchId: 20, punchAt: new Date('2026-12-07T00:20:00Z'), type: 'out' }]);
  });

  it('"Vào" / "vao" / "Ra" mean in / out; another word only once someone explained it', () => {
    const at = (h: string, type: string) => row({ punch_time: `2026-12-07 ${h}:00:00`, type });
    const { good, bad } = checkRows([at('07', 'Vào'), at('17', 'RA'), at('18', 'Vào'.normalize('NFD')), at('19', 'vao'), at('20', ' OUT1 '), at('21', '3')], DEFAULT_MAPPING, { ...lookup, words: new Map([['out1', 'out']]) });
    expect(good.map((g) => g.type)).toEqual(['in', 'out', 'in', 'in', 'out']);
    expect(bad.map((b) => b.reason)).toEqual(['bad_type']);
  });

  it('uses the column mapping', () => {
    const mapping = { staff_code: 'Mã NV', branch_code: undefined, punch_time: 'Giờ', type: 'Loại' };
    const { good } = checkRows([{ 'Mã NV': 'NV001', Giờ: '2026-12-07 07:00', Loại: 'in' }], mapping, lookup);
    expect(good).toHaveLength(1);
  });
});

describe('checkRows on the seed file matches its answer key', () => {
  const g = generate({ seed: 42, from: '2026-12-07', days: 14, badRate: 0.05, daysOff: [] });
  const seedLookup: Lookup = {
    staff: new Map(g.staff.map((s, i) => [s.code, { id: i + 1, branchId: g.branches.findIndex((b) => b.code === s.branchCode) + 1 }])),
    branches: new Map(g.branches.map((b, i) => [b.code, i + 1])),
  };

  it('finds exactly the planted bad rows, with the same reasons', () => {
    const { records } = parseCsv(toCsv(g.rows));
    const { good, bad } = checkRows(records, DEFAULT_MAPPING, seedLookup);
    expect(bad.map(({ rowNo, reason }) => ({ rowNo, reason }))).toEqual(g.errors);
    expect(good.length + bad.length).toBe(g.rows.length);
  });
});
