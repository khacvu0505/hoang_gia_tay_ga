import { readFileSync } from 'node:fs';
import { fits, gridOf, readGrids } from './month-grid.js';

const fixture = (name: string) => readFileSync(new URL(`../../test/fixtures/${name}`, import.meta.url));
const W = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const numbers = Array.from({ length: 31 }, (_, i) => String(i + 1));
const weekdays = numbers.map((_, i) => W[(i + 3) % 7]); // 1/10/2026 = T5
const sheet = (title: string, rows: string[][], days = weekdays) => [[title], ['Mã NV', 'Tên', 'Chi nhánh', ...days], ['', '', '', ...numbers], ...rows];

describe('month grid (made-up file, layout of the client)', () => {
  it('finds the sheet, the month and the people; leaves out the total row', async () => {
    const grids = await readGrids(fixture('month-grid.xlsx'));
    expect(grids).toHaveLength(1);
    const [g] = grids;
    expect(g).toMatchObject({ sheet: 'Chấm công T10', month: '2026-10', days: 31 });
    expect(g.rows.map((r) => [r.row, r.code, r.branch, r.note])).toEqual([
      [6, 'NV901', '11 MẪU', null], [7, 'NV902', '11 MẪU', null], [8, null, '11 MẪU', 'Vào làm 12/10, đã nghỉ việc'], [9, 'NV903', '22 Mẫu', null],
    ]);
  });

  it('reads every kind of mark', async () => {
    const [{ rows }] = await readGrids(fixture('month-grid.xlsx'));
    const cell = (r: number, day: number) => rows[r].cells.find((c) => c.day === day);
    expect(cell(0, 1)).toEqual({ day: 1, kind: 'full' });
    expect(cell(0, 5)).toEqual({ day: 5, kind: 'off' });
    expect(cell(0, 9)).toEqual({ day: 9, kind: 'half' });
    expect(cell(1, 1)).toEqual({ day: 1, kind: 'text', text: '777' });
    expect(cell(1, 12)).toEqual({ day: 12, kind: 'full', lateAt: '07:35' });
    expect(cell(2, 11)).toBeUndefined();
    expect(cell(2, 18)).toEqual({ day: 18, kind: 'left' });
    expect(cell(3, 4)).toEqual({ day: 4, kind: 'text', text: 'PVĐ' });
  });

  it('a file of punches is not a grid', async () => {
    expect(await readGrids(fixture('date-cells.xlsx'))).toEqual([]);
    expect(await readGrids(fixture('vietnamese-title.xlsx'))).toEqual([]);
  });

  it('text cells: 0,5, off in small letters, 7h40; headings and people who left before are skipped', () => {
    const g = gridOf('T10', sheet('Bảng công tháng 10 năm 2026', [
      ['Nhóm thợ'],
      ['0012', 'Người A', 'CN01', '0,5', 'off', '7h40', 'P'],
      ['NV7', 'Người B', 'CN01', ...numbers.map(() => 'NV')],
      ['', 'Người C', 'CN01', '1'],
    ]))!;
    expect(g.month).toBe('2026-10');
    expect(g.rows.map((r) => [r.row, r.code, r.name])).toEqual([[5, '0012', 'Người A'], [7, null, 'Người C']]);
    expect(g.rows[0].cells).toEqual([{ day: 1, kind: 'half' }, { day: 2, kind: 'off' }, { day: 3, kind: 'full', lateAt: '07:40' }, { day: 4, kind: 'text', text: 'P' }]);
  });

  it('a title that does not fit the weekdays is not believed; no title → no month', () => {
    const row = [['NV1', '', 'CN01', '1']];
    expect(gridOf('x', sheet('Tháng 11/2026', row))!.month).toBeNull();
    expect(gridOf('x', sheet('Bảng công', row))!.month).toBeNull();
    expect(gridOf('x', [['Bảng công']])).toBeNull();
  });

  it('fits: weekdays, and no mark on a day the month does not have', () => {
    const { rows } = gridOf('x', sheet('', [['NV1', '', 'CN01', ...numbers.map(() => '1')]]))!;
    expect(fits('2026-10', 31, weekdays, rows)).toBe(true);
    expect(fits('2026-09', 31, null, rows)).toBe(false); // 30 days
    expect(fits('2026-12', 31, null, rows)).toBe(true); // no weekday row: any month of 31 days
    expect(fits('2026-10', 28, null, [])).toBe(false);
  });
});
