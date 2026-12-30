// "Cần chú ý" on Tổng quan: only what makes the numbers of the company wrong or low, at most three lines (user, 27/12:
// "những thông tin quan trọng thôi"). Daily work (questions, lines to approve) has its number in the menu; lateness is on Chấm công.
import type { PageKey } from '../App';
import type { BranchDay } from '../dashboard/attendanceDay';
import { type BranchMonth, vndExact, pct1 } from '../sales/sales';
import { dm } from '../sales/view';
import { addressOf } from '../text';
import { whichDays } from '../sales/pace';

export type To = { page: PageKey; query?: string };
/** A line in the window behind a kind. `staffId` opens that person, `to` a page. */
export type TodoItem = { key: string; name: string; sub?: string; value?: string; valueSub?: string; to?: To; staffId?: number };
export type Todo = {
  key: string;
  icon: 'book' | 'clock' | 'shop';
  title: string;
  detail: string;
  /** Where a press goes; without it the items open in a window. */
  to?: To;
  items: TodoItem[];
  /** Under the title of the window. */
  about?: string;
};

type Shop = { code: string; name: string };
const MOST = 2; // names in the small text; the window has all of them
const some = (names: string[]) => names.slice(0, MOST).join(', ') + (names.length > MOST ? ` và ${names.length - MOST} chi nhánh khác` : '');

/** One item needs no window: a press opens it at once. */
const listed = (t: Omit<Todo, 'to'>): Todo[] => (t.items.length ? [{ ...t, to: t.items.length === 1 ? t.items[0].to : undefined }] : []);

type Missing = { key: string; icon: Todo['icon']; what: string; /** Whole days that are not in. */ days: string[]; /** The newest day there is, and its branches that are not in. */ last: string; shops: TodoItem[]; to: To };
/** One line for one kind of data: whole days first, the branches of the newest day in the small text; without such days the branches by name. */
function missing({ key, icon, what, days, last, shops, to }: Missing): Todo[] {
  if (!days.length) return listed({ key, icon, title: `${shops.length} chi nhánh thiếu ${what} ${dm(last)}`, detail: some(shops.map((s) => s.name)), items: shops });
  const one = days.length === 1;
  const also = shops.length ? `Ngày ${dm(last)} thiếu ${shops.length} chi nhánh` : '';
  return [{ key, icon, title: one ? `Chưa có ${what} ngày ${dm(days[0])}` : `Chưa có ${what} ${days.length} ngày`, detail: [one ? '' : whichDays(days), also].filter(Boolean).join('. ') || `Mới có đến ${dm(last)}`, items: [], to }];
}

export const bookTodo = (days: string[], last: string, noBook: Shop[]): Todo[] =>
  missing({ key: 'book', icon: 'book', what: 'sổ thu', days, last, shops: noBook.map(shopItem), to: { page: 'ledger' } });

export const clockTodo = (days: string[], last: string, branches: BranchDay[]): Todo[] =>
  missing({
    key: 'clock',
    icon: 'clock',
    what: 'chấm công',
    days,
    last,
    shops: branches.filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0).map((b) => ({ key: b.code, name: addressOf(b.name), sub: b.code, to: { page: 'attendance', query: `branch=${b.branchId}` } })),
    to: { page: 'upload' },
  });

export function slowTodo(month: BranchMonth[], date: string): Todo[] {
  const slow = month.filter((m) => m.status === 'behind').sort((a, b) => a.reached - b.reached);
  return listed({
    key: 'slow',
    icon: 'shop',
    title: `${slow.length} chi nhánh chậm KPI nhiều`,
    detail: some(slow.map((m) => `${addressOf(m.name)} đạt ${pct1(m.reached)}`)),
    about: `Tính đến hết ${dm(date)}, chậm nhất ở trên`,
    items: slow.map((m) => ({ ...shopItem(m), sub: m.missing.length ? `chưa có sổ thu ${m.missing.length} ngày` : m.code, value: pct1(m.reached), valueSub: `còn thiếu ${vndExact(m.remaining)}` })),
  });
}

function shopItem(m: Shop): TodoItem {
  return { key: m.code, name: addressOf(m.name), sub: m.code, to: { page: 'sales', query: `branch=${m.code}` } };
}
