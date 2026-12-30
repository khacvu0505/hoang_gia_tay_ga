import { describe, expect, it } from 'vitest';
import type { BranchDay } from '../dashboard/attendanceDay';
import { againstPace, missingDays, missingWords, whichDays } from '../sales/pace';
import type { BranchMonth } from '../sales/sales';
import { salesLine } from './overview-story';
import { bookTodo, clockTodo, slowTodo, type Todo } from './todos';

const M = 1_000_000;
const v = (revenue: number, target: number, left = 9) => ({ revenue, target, lack: Math.max(0, target - revenue), left });
const said = (revenue: number, target: number, date = '2026-12-22', left = 9) => {
  const p = againstPace(v(revenue, target, left), date);
  return p && [p.kind, p.strong + p.rest, salesLine(p, date, left)];
};

describe('ahead or behind in money', () => {
  it('says the money, and the word agrees with kịp / chậm', () => {
    expect(said(6206.05 * M, 8570 * M)).toEqual(['over', 'Vượt 124.114.516\u00a0đ so với mức cần đến 22/12', 'Doanh thu đến 22/12 kịp KPI.']);
    expect(said(5000 * M, 8570 * M)).toEqual(['under', 'Thiếu 1.081.935.484\u00a0đ so với mức cần đến 22/12', 'Doanh thu đến 22/12 đang chậm so với KPI.']);
  });
  it('a little under that shows as the same percent is "vừa đủ", never "thiếu"', () => {
    expect(said(6081 * M, 8570 * M)?.slice(0, 2)).toEqual(['even', 'Vừa đủ mức cần đến 22/12']);
  });
  it('KPI reached, the last day, and no KPI', () => {
    expect(said(8600 * M, 8570 * M)).toEqual(['reached', 'Đã đạt KPI tháng', 'Tháng 12 đã đạt KPI.']);
    expect(said(8000 * M, 8570 * M, '2026-12-31', 0)).toEqual(['under', 'Thiếu 570.000.000\u00a0đ so với KPI tháng', 'Tháng 12 không đạt KPI.']);
    expect(said(5 * M, 0)).toBeNull();
    expect(salesLine(null, '2026-12-22', 9)).toBeNull();
  });
  it('the first day of the month', () => expect(said(300 * M, 3100 * M, '2026-12-01', 30)?.[1]).toBe('Vượt 200.000.000\u00a0đ so với mức cần đến 01/12'));
});

describe('days that are not in', () => {
  const none = () => false;
  it('counts to yesterday, not today', () => {
    expect(missingWords(missingDays('2026-12-22', '2026-12-27', none))).toBe('chưa có 23/12–26/12');
    expect(missingWords(missingDays('2026-12-25', '2026-12-27', none))).toBe('chưa có 26/12');
    expect([missingDays('2026-12-26', '2026-12-27', none), missingDays('2026-12-27', '2026-12-27', none)]).toEqual([[], []]);
    expect(missingWords([])).toBeNull();
  });
  it('a day the whole company is closed is not missing; also over the new year', () => {
    expect(missingWords(missingDays('2026-12-30', '2027-01-03', (d) => d === '2027-01-01'))).toBe('chưa có 2 ngày');
    expect(missingDays('2027-02-04', '2027-02-06', () => true)).toEqual([]);
  });
});

describe('Cần chú ý', () => {
  const shop = (n: number, o: Partial<BranchMonth> = {}) => ({ code: `CN0${n}`, name: `Tay Ga · ${n} Phố`, status: 'ahead', reached: 0.8, remaining: 5 * M, missing: [], ...o }) as BranchMonth;
  const day = (n: number, o: Partial<BranchDay> = {}) => ({ branchId: n, code: `CN0${n}`, name: `Tay Ga · ${n} Phố`, staffTotal: 5, sourceStatus: 'received', ...o }) as BranchDay;
  const said = (l: Todo[]) => l.map((t) => [t.title, t.detail, t.to?.query ?? t.to?.page ?? 'window']);

  it('whole days and the branches of the newest day are one line', () => {
    expect(said(bookTodo(['2026-12-23', '2026-12-24'], '2026-12-22', [shop(1), shop(2)]))).toEqual([['Chưa có sổ thu 2 ngày', 'Từ 23/12 đến 24/12. Ngày 22/12 thiếu 2 chi nhánh', 'ledger']]);
    expect(said(clockTodo(['2026-12-26'], '2026-12-25', [day(1)]))).toEqual([['Chưa có chấm công ngày 26/12', 'Mới có đến 25/12', 'upload']]);
    expect(said(clockTodo(['2026-12-26'], '2026-12-25', [day(1, { sourceStatus: 'missing' })]))[0][1]).toBe('Ngày 25/12 thiếu 1 chi nhánh');
    expect(whichDays(['2026-12-30', '2026-12-31', '2027-01-02'])).toBe('Ngày 30/12, 31/12, 02/01');
  });
  it('no whole day missing: the branches by name, one of them opens at once, more than two are counted', () => {
    expect(said(bookTodo([], '2026-12-26', [shop(1)]))).toEqual([['1 chi nhánh thiếu sổ thu 26/12', '1 Phố', 'branch=CN01']]);
    const [t] = bookTodo([], '2026-12-26', [1, 2, 3, 4].map((n) => shop(n)));
    expect([t.detail, t.items.length, t.to]).toEqual(['1 Phố, 2 Phố và 2 chi nhánh khác', 4, undefined]);
    expect(said(clockTodo([], '2026-12-26', [day(1, { sourceStatus: 'missing' }), day(2, { sourceStatus: 'closed' }), day(3, { sourceStatus: 'missing', staffTotal: 0 })]))).toEqual([['1 chi nhánh thiếu chấm công 26/12', '1 Phố', 'branch=1']]);
  });
  it('slow branches, the slowest first', () => {
    const l = slowTodo([shop(1, { status: 'behind', reached: 0.6 }), shop(2, { status: 'behind', reached: 0.5, missing: ['2026-12-22'] }), shop(3)], '2026-12-22');
    expect(said(l)).toEqual([['2 chi nhánh chậm KPI nhiều', '2 Phố đạt 50,0%, 1 Phố đạt 60,0%', 'window']]);
    expect(l[0].items[0]).toMatchObject({ sub: 'chưa có sổ thu 1 ngày', value: '50,0%', valueSub: 'còn thiếu 5.000.000\u00a0đ' });
  });
  it('all in and nobody slow give no line', () => expect([...bookTodo([], '2026-12-26', []), ...clockTodo([], '2026-12-26', [day(1)]), ...slowTodo([shop(1)], '2026-12-26')]).toEqual([]));
});
