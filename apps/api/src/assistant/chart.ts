// The picture under an answer. The AI only names one of these charts; what is in it comes from our own data and never passes through the AI.
import type { PeriodKey } from '../sales/periods.js';

/** `value` is the length of the bar, `text` the number beside it. `code`: of the branch or of the person; names of people are put in later. */
export type Row = { code: string; label: string; value: number; text: string };
export type Chart =
  | { kind: 'list'; of: 'branch' | 'staff'; tone: 'up' | 'down' | 'plain'; title: string; about: string; rows: Row[] }
  | { kind: 'periods'; period: PeriodKey; title: string; about: string; to: string; bars: { from: string; to: string; beforeFrom: string; beforeTo: string; now: number; before: number }[] }
  | { kind: 'days'; title: string; about: string; days: { date: string; late: number; absent: number }[] };

export const SALES_CHARTS = ['none', 'biggest_drop', 'biggest_rise', 'highest_revenue', 'lowest_revenue', 'over_time'] as const;
export const ATTENDANCE_CHARTS = ['none', 'late_people', 'last_14_days'] as const;
export const LATE_CHARTS = ['none', 'people'] as const;

const MOST_ROWS = 8;
/** One bar alone compares nothing: no chart then. `all`: "8 trong 12 chi nhánh giảm" is only said when some are left out. */
export function list(of: 'branch' | 'staff', tone: 'up' | 'down' | 'plain', title: string, about: string, rows: Row[], all: string): Chart | undefined {
  if (rows.length < 2) return undefined;
  const cut = rows.length > MOST_ROWS ? `. ${MOST_ROWS} trong ${rows.length} ${all}` : '';
  return { kind: 'list', of, tone, title, about: `${about[0].toUpperCase()}${about.slice(1)}${cut}`, rows: rows.slice(0, MOST_ROWS) };
}
