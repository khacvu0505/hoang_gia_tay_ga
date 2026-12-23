// Points for the "Theo thời gian" chart. A week is the AVERAGE per day with data, not a total:
// a week cut short by the chosen range (or a missing file) would otherwise look like a sudden drop.
import dayjs from 'dayjs';

/** Day view: counts, with their date. Week view: average per working day (`days` days), with the week totals for the hover box. */
export type TrendPoint = { label: string; date?: string; late: number; absent: number; days: number; lateTotal?: number; absentTotal?: number };

type Day = { date: string; late: number; absent: number };

/** Weeks start on Monday. 2 weeks is enough for "this week vs last week"; 1 week has nothing to compare with. */
export const MIN_WEEKS = 2;

const mondayOf = (date: string) => {
  const d = dayjs(date);
  return d.subtract((d.day() + 6) % 7, 'day');
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function trendPoints(days: Day[], grain: 'day' | 'week'): TrendPoint[] {
  if (grain === 'day') return days.map((d) => ({ label: dayjs(d.date).format('DD/MM'), date: d.date, late: d.late, absent: d.absent, days: 1 }));
  const fullWeek = 7; // shops open every day
  const weeks = new Map<string, { late: number; absent: number; days: number }>();
  for (const d of days) {
    const key = mondayOf(d.date).format('DD/MM');
    const w = weeks.get(key) ?? { late: 0, absent: 0, days: 0 };
    w.late += d.late;
    w.absent += d.absent;
    w.days += 1;
    weeks.set(key, w);
  }
  return [...weeks].map(([monday, w]) => ({
    label: `Tuần ${monday}${w.days < fullWeek ? ` (${w.days} ngày)` : ''}`,
    late: round1(w.late / w.days),
    absent: round1(w.absent / w.days),
    days: w.days,
    lateTotal: w.late,
    absentTotal: w.absent,
  }));
}
