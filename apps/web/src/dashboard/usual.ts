// Is a number of today high or low? It is set beside the average of the days before.
import type { DayRow } from './attendanceDay';

export type Counted = 'absent' | 'late' | 'early' | 'missingOut';
const LEAST = 3; // days to compare with; fewer say nothing about "mọi ngày"

/** Average per day, without the day itself. Days when a branch sent nothing, or nobody worked, are left out: their numbers are too low. null = nothing to compare with. */
export function usualDay(days: DayRow[], date: string): Record<Counted, number> | null {
  const before = days.filter((d) => d.date < date && d.staffTotal > 0 && d.branchesMissing === 0);
  if (before.length < LEAST) return null;
  const mean = (k: Counted) => before.reduce((a, d) => a + d[k], 0) / before.length;
  return { absent: mean('absent'), late: mean('late'), early: mean('early'), missingOut: mean('missingOut') };
}

export function besideUsual(n: number, usual: number): string {
  const most = Math.round(usual);
  if (most === n) return 'như mọi ngày';
  return most === 0 ? 'mọi ngày không ai' : `mọi ngày khoảng ${most}`;
}
