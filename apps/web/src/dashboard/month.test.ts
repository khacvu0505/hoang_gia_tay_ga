import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { toXlsx } from '../sales/xlsx';
import { readAttendanceLink } from './dayLists';
import { awayFirst, dayRanges, monthSheets, placesOf, type MonthData } from './month';

const data: MonthData = {
  month: '2026-10', emptyDays: ['2026-10-30', '2026-10-31'],
  people: [{ staffId: 1, code: 'NV1', name: 'A', branches: 'CN01', work: 25.5, away: 7, awayAt: [{ code: 'CN10', days: 7 }], half: 1, off: 4, late: 2, absent: 1, noData: 0 }],
  helpers: [{ staffId: 2, code: 'NV2', name: 'B', branch: 'CN04', days: 3 }],
};

describe('báo cáo tháng', () => {
  it('branches are named by their street', () => {
    const streets = new Map([['CN01', '394 Nguyễn Chí Thanh'], ['CN05', '702 Nguyễn Đình Chiểu']]);
    expect(placesOf('CN01', streets)).toBe('394 Nguyễn Chí Thanh');
    expect(placesOf('CN01, CN05', streets)).toBe('394 Nguyễn Chí Thanh và 702 Nguyễn Đình Chiểu');
    expect(placesOf('CN99', streets)).toBe('CN99');
  });
  it('only the people who worked elsewhere, the longest first; the list itself keeps its order', () => {
    const one = data.people[0], people = [{ ...one, staffId: 1, away: 2.5 }, { ...one, staffId: 2, away: 0 }, { ...one, staffId: 3, away: 14 }];
    expect(awayFirst(people).map((p) => p.staffId)).toEqual([3, 1]);
    expect(people.map((p) => p.staffId)).toEqual([1, 2, 3]);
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
