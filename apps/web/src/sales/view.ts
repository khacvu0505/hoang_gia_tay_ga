// What Kinh doanh says about one month, for all branches or for one brand. Pure numbers and words; the page only draws them.
import dayjs from 'dayjs';
import { daysUntil, money, type BranchDaySales, type BranchMonth } from './sales';

export const WEEKDAY = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const weekday = (d: string) => WEEKDAY[dayjs(d).day()];
/** In the middle of a sentence: "thứ Ba", "Chủ nhật". */
export const weekdayIn = (d: string) => weekday(d).replace('Thứ', 'thứ');
export const dm = (d: string) => dayjs(d).format('DD/MM');

/** Revenue of a branch on a day; null = not known: no sổ thu, or one whose lines all still wait. */
export type Known = (code: string, date: string) => number | null;
export function knownRevenue(days: BranchDaySales[]): Known {
  const by = new Map(days.map((d) => [d.code + d.date, d]));
  return (code, date) => {
    const d = by.get(code + date);
    return !d || (d.visits === 0 && d.waiting > 0) ? null : d.revenue;
  };
}

const total = (codes: string[], known: Known, date: string) => {
  const v = codes.map((c) => known(c, date)).filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};
const back = (date: string, days: number) => dayjs(date).subtract(days, 'day').format('YYYY-MM-DD');

/** This day against the same weekday a week before, only over the branches known on both days. null = none. */
export function againstLastWeek(codes: string[], known: Known, date: string): { before: number; change: number } | null {
  const both = codes.filter((c) => known(c, date) !== null && known(c, back(date, 7)) !== null);
  const before = total(both, known, back(date, 7));
  return before ? { before, change: total(both, known, date)! / before - 1 } : null;
}

export function monthView(shops: BranchMonth[], rows: BranchDaySales[], date: string) {
  const codes = shops.map((s) => s.code);
  const known = knownRevenue(rows);
  const dates = daysUntil(date);
  const inMonth = dayjs(date).daysInMonth();
  const left = inMonth - dates.length;
  const sum = (k: 'revenueMonth' | 'target') => shops.reduce((a, s) => a + s[k], 0);
  const [revenue, target] = [sum('revenueMonth'), sum('target')];
  const lack = Math.max(0, target - revenue);
  const perDay = dates.map((d) => total(codes, known, d));
  const withBook = perDay.filter((v) => v !== null).length;
  const set = new Set(codes);
  const visitsOn = new Map<string, number>();
  for (const r of rows) if (set.has(r.code)) visitsOn.set(r.date, (visitsOn.get(r.date) ?? 0) + r.visits);
  return {
    known,
    dates,
    inMonth,
    left,
    revenue,
    target,
    lack,
    /** null on the last day of the month. */
    need: left > 0 ? lack / left : null,
    average: withBook ? revenue / withBook : 0,
    perDay,
    visits: dates.map((d, i) => (perDay[i] === null ? null : (visitsOn.get(d) ?? 0))),
    /** The same weekday, five times: the four weeks before and the day itself. */
    weeks: [28, 21, 14, 7, 0].map((n) => back(date, n)).map((d) => ({ date: d, value: total(codes, known, d) })),
    lastWeek: againstLastWeek(codes, known, date),
    noBook: shops.filter((s) => s.revenueDay === null),
    behind: shops.filter((s) => s.status === 'behind').length,
    near: shops.filter((s) => s.status === 'near').length,
    ahead: shops.filter((s) => s.status === 'ahead').length,
  };
}
export type MonthView = ReturnType<typeof monthView>;

/** The conclusion in words, made by rules. `strong` parts are bold. */
export function story(v: MonthView, who: string, inTime: boolean): { text: string; strong?: boolean }[] {
  const out: { text: string; strong?: boolean }[] = [];
  if (v.lack === 0) out.push({ text: `${who} đã đạt KPI. `, strong: true });
  else {
    out.push({ text: `${who} ${v.need === null ? 'không đạt KPI' : inTime ? 'đang kịp KPI' : 'đang chậm so với KPI'}`, strong: true });
    out.push({ text: `, mỗi ngày thu ${money(v.average)}. ` });
  }
  if (v.behind) out.push({ text: `${v.behind} chi nhánh chậm nhiều.`, strong: true });
  else out.push({ text: v.near ? `${v.near} chi nhánh hơi chậm.` : 'Mọi chi nhánh đều kịp.' });
  return out;
}
