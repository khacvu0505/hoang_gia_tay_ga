// Points for the chart "Trễ và vắng". A week is its TOTAL (user, 26/12: "14,9 người" a day was hard to read).
// A week cut short by the chosen range (or a missing file) says how many days it has, so that it does not look like a drop.
import dayjs from 'dayjs';

/** Day view: people of that day, with its date. Week view: the days added up (`days` of them have data), so one person late twice counts twice. */
export type TrendPoint = { label: string; date?: string; late: number; absent: number; days: number };

type Day = { date: string; late: number; absent: number };

/** Weeks start on Monday. 2 weeks is enough for "this week vs last week"; 1 week has nothing to compare with. */
export const MIN_WEEKS = 2;

const mondayOf = (date: string) => {
  const d = dayjs(date);
  return d.subtract((d.day() + 6) % 7, 'day');
};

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
    ...w,
  }));
}
