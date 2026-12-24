import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { type BranchBill, type BranchDay, branchQuery, dayLines, monthLines, type MonthRow, readBranchLink, visitsOf } from './branch';
import { branchSheets } from './branchFile';
import { excelDay, toXlsx } from './xlsx';

const day = (date: string, revenue: number, o: Partial<BranchDay> = {}): BranchDay => ({ date, code: 'CN01', revenue, visits: 2, waiting: 0, drafts: 0, sample: false, whole: false, ...o });
const bar = { from: '2026-12-01', to: '2026-12-03', beforeFrom: '2025-12-01', beforeTo: '2025-12-03' };
const row = (o: Partial<MonthRow> = {}): MonthRow => ({ month: '2026-12', bar, total: 300, days: 3, now: 300, before: 200, matched: 3, ...o });

describe('trang chi nhánh', () => {
  it('the link', () => {
    expect(readBranchLink('#/sales')).toBeNull();
    expect(readBranchLink('#/sales?branch=CN10')).toEqual({ code: 'CN10', month: null });
    expect(readBranchLink(`#/sales?${branchQuery('CN 1&0', '2026-11')}`)).toEqual({ code: 'CN 1&0', month: '2026-11' });
    expect(readBranchLink('#/sales?branch=CN10&month=2026-13')).toEqual({ code: 'CN10', month: null });
  });
  it('every day is there, the newest first; a missing or waiting day is not a 0', () => {
    const lines = dayLines({ days: [day('2026-03-29', 5, { whole: true, visits: 1 }), day('2026-03-30', 0, { visits: 0, waiting: 70, drafts: 1 }), day('2026-03-31', 0, { visits: 0 })], before: [day('2026-02-28', 9), day('2026-02-03', 4)] }, '2026-03-31');
    expect(lines).toHaveLength(31);
    expect(lines.slice(0, 5).map((l) => [l.date.slice(8), l.state, l.revenue, l.visits, l.before])).toEqual([['31', 'ok', 0, 0, null], ['30', 'waits', null, null, null], ['29', 'ok', 5, null, null], ['28', 'no-book', null, null, 9], ['27', 'no-book', null, null, null]]);
    expect(lines.at(-3)!.before).toBe(4);
    expect(dayLines({ days: [], before: [day('2025-12-01', 8)] }, '2026-01-01')[0].before).toBe(8);
  });
  it('customers are not counted when a day only has a total', () => {
    expect([visitsOf([day('2026-12-01', 1), day('2026-12-02', 1)]), visitsOf([day('2026-12-01', 1), day('2026-12-02', 1, { whole: true })]), visitsOf([])]).toEqual([4, null, null]);
  });
  it('months: no percentage without enough days, then the whole amount', () => {
    expect(monthLines([row(), row({ matched: 1, now: 100, before: 90 }), row({ total: null, days: 0, now: 0, before: 0, matched: 0 })]).map((m) => [m.now, m.before, m.change])).toEqual([[300, 200, 0.5], [300, null, null], [0, null, null]]);
  });
});

describe('file Excel', () => {
  it('days as Excel counts them', () => {
    expect([excelDay('1900-03-01'), excelDay('2026-12-22')]).toEqual([61, 46378]);
  });
  it('one sheet each, phones keep their 0, text is safe', () => {
    const bill = { id: 1, photoId: null, serial: '001', date: '2026-12-01', paperDate: '2026-01-21', plate: '01234', phone: '0900000001', bike: null, customerName: '=1+1 <b>&"\u0001', total: 950_000, notes: null, status: 'confirmed', reasons: [], state: 'matched', items: [{ no: 1, work: null, amount: 0 }] } as BranchBill;
    const data = { lastDate: '2026-12-03', month: '2026-12', to: '2026-12-03', days: [day('2026-12-01', 100, { sample: true }), day('2026-12-03', 200)], before: [], compare: [] };
    const files = unzipSync(toXlsx(branchSheets({ code: 'CN01', name: 'A · B' }, data, [row()], { total: 1, bills: [bill] })));
    const text = (n: string) => strFromU8(files[n]);
    expect(text('xl/workbook.xml').match(/<sheet name="[^"]+"/g)).toEqual(['<sheet name="Theo ngày"', '<sheet name="Theo tháng"', '<sheet name="Hóa đơn"', '<sheet name="Chi tiết hóa đơn"']);
    const days = text('xl/worksheets/sheet1.xml');
    expect(days).toContain('Chưa có sổ thu');
    expect(days).toContain('Có số liệu mẫu');
    expect(days).not.toMatch(/Cùng ngày tháng trước|Đang chờ duyệt/); // not wanted in the file (user, 23/12)
    expect(days).toMatch(/Cộng<\/t><\/is><\/c><c r="B\d+" s="2"><v>300<\/v>/);
    const bills = text('xl/worksheets/sheet3.xml');
    expect(bills).toContain('t="inlineStr"><is><t xml:space="preserve">0900000001<');
    expect(bills).toContain('=1+1 &lt;b&gt;&amp;&quot;<');
    expect(bills).toContain(`<v>${excelDay('2026-01-21')}</v>`); // the day on the paper is another one
    expect(bills).not.toContain('<f>');
    expect(text('xl/worksheets/sheet4.xml')).toContain('(không đọc được)');
  });
});
