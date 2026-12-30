// Where the month should be by now: ahead or behind in money, and which days are not in yet. Shared by Tổng quan and Kinh doanh, so both say the same.
import dayjs from 'dayjs';
import { vndExact, paceOn, paceStatus } from './sales';
import { dm, type MonthView } from './view';

/** Today in Vietnam, whatever the computer is set to. */
export const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export type Pace = {
  /** 0..1, where the month should be at the end of this day. */
  need: number;
  kind: 'reached' | 'over' | 'even' | 'under';
  /** The number, then the rest of the sentence: "Vượt 124.000.000 đ" + " so với mức cần đến 22/12". */
  strong: string;
  rest: string;
};

/** Ahead or behind in money. The word always agrees with "kịp / chậm", which compares at one decimal (`paceStatus`). null = no KPI set. */
export function againstPace(v: Pick<MonthView, 'revenue' | 'target' | 'lack' | 'left'>, date: string): Pace | null {
  if (v.target <= 0) return null;
  const need = paceOn(date);
  if (v.lack === 0) return { need, kind: 'reached', strong: 'Đã đạt KPI tháng', rest: '' };
  const apart = v.revenue - v.target * need;
  if (paceStatus(v.revenue / v.target, need) !== 'ahead') return { need, kind: 'under', strong: `Thiếu ${vndExact(-apart)}`, rest: v.left ? ` so với mức cần đến ${dm(date)}` : ' so với KPI tháng' };
  if (apart < 1) return { need, kind: 'even', strong: 'Vừa đủ', rest: ` mức cần đến ${dm(date)}` }; // "kịp" by its one decimal, but not a đồng over
  return { need, kind: 'over', strong: `Vượt ${vndExact(apart)}`, rest: ` so với mức cần đến ${dm(date)}` };
}

/** The days after the newest one, up to yesterday, that are not in. Today is not over yet; a day the whole company is closed is not missing. */
export function missingDays(lastDate: string, today: string, closed: (date: string) => boolean): string[] {
  const out: string[] = [];
  for (let d = dayjs(lastDate).add(1, 'day'); d.format('YYYY-MM-DD') < today; d = d.add(1, 'day')) {
    const day = d.format('YYYY-MM-DD');
    if (!closed(day)) out.push(day);
  }
  return out;
}

/** Which days, for the small text of Cần chú ý: "Từ 23/12 đến 26/12", or their dates when a closed day lies between. */
export function whichDays(days: string[]): string {
  const [from, to] = [days[0], days.at(-1)!];
  if (dayjs(to).diff(from, 'day') + 1 === days.length) return `Từ ${dm(from)} đến ${dm(to)}`;
  return days.length <= 4 ? `Ngày ${days.map(dm).join(', ')}` : `Trong khoảng ${dm(from)} đến ${dm(to)}`;
}

/** "chưa có 26/12", "chưa có 23/12–26/12", or a count when there is a closed day between them. */
export function missingWords(days: string[]): string | null {
  if (!days.length) return null;
  const [from, to] = [days[0], days.at(-1)!];
  if (from === to) return `chưa có ${dm(from)}`;
  return dayjs(to).diff(from, 'day') + 1 === days.length ? `chưa có ${dm(from)}–${dm(to)}` : `chưa có ${days.length} ngày`;
}
