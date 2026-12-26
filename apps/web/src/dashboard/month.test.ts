import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { toXlsx } from '../sales/xlsx';
import { readAttendanceLink } from './dayLists';
import { awayText, dayRanges, monthSheets, type MonthData } from './month';

const data: MonthData = {
  month: '2026-10', emptyDays: ['2026-10-30', '2026-10-31'],
  people: [{ staffId: 1, code: 'NV1', name: 'A', branches: 'CN01', work: 25.5, away: 7, awayAt: [{ code: 'CN10', days: 7 }], half: 1, off: 4, late: 2, absent: 1, noData: 0 }],
  helpers: [{ staffId: 2, code: 'NV2', name: 'B', branch: 'CN04', days: 3 }],
};

describe('báo cáo tháng', () => {
  it('days at other branches say where', () => {
    expect(awayText(data.people[0])).toBe('7 (CN10)');
    expect(awayText({ away: 9.5, awayAt: [{ code: 'CN10', days: 7 }, { code: 'CN04', days: 2.5 }] })).toBe('9,5 (CN10: 7, CN04: 2,5)');
    expect(awayText({ away: 0, awayAt: [] })).toBe('');
  });
  it('days in a row are one range', () => {
    expect(dayRanges(['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-07'])).toBe('01/10 đến 03/10, 07/10');
  });
  it('Excel keeps the half day, and has the helpers', () => {
    const files = unzipSync(toXlsx(monthSheets(data, 'CN01')));
    expect(strFromU8(files['xl/worksheets/sheet1.xml'])).toMatch(/<c r="D\d+"><v>25\.5<\/v>/); // not the style without decimals
    expect(strFromU8(files['xl/worksheets/sheet1.xml'])).toContain('30/10 đến 31/10');
    expect(strFromU8(files['xl/worksheets/sheet2.xml'])).toContain('CN04');
  });
  it('the link of a month', () => {
    expect(readAttendanceLink('#/attendance?month=2026-10')).toEqual({ month: '2026-10' });
    expect(readAttendanceLink('#/attendance?month=2026-13')).toEqual({});
  });
});
