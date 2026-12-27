// The days of the chart "Trễ và vắng mỗi ngày": every day of the range is there, also the ones without numbers.
import dayjs from 'dayjs';
import { D, type DayRow, type Meta } from './attendanceDay';

/** `why` = there are no numbers, and the reason in two words. `partly` = a branch has not sent that day. */
export type DayCounts = { date: string; late: number; absent: number; why: string | null; partly: boolean };

/** The newest `n` days, or the `n` days up to the chosen one when that lies before them. */
export function chartRange(date: string, meta: NonNullable<Meta>, n: number): [string, string] {
  const back = (d: string) => dayjs(d).subtract(n - 1, 'day').format(D);
  const to = date >= back(meta.lastDate) ? meta.lastDate : date;
  const from = back(to);
  return [from < meta.firstDate ? meta.firstDate : from, to];
}

export function daysBetween(rows: DayRow[], from: string, to: string): DayCounts[] {
  const by = new Map(rows.map((r) => [r.date, r]));
  const out: DayCounts[] = [];
  for (let d = dayjs(from); d.format(D) <= to; d = d.add(1, 'day')) {
    const date = d.format(D);
    const r = by.get(date);
    if (!r || r.staffTotal === 0) out.push({ date, late: 0, absent: 0, why: r && r.branchesMissing === 0 && r.branchesClosed > 0 ? 'nghỉ' : 'chưa có', partly: false });
    else out.push({ date, late: r.late, absent: r.absent, why: null, partly: r.branchesMissing > 0 });
  }
  return out;
}
