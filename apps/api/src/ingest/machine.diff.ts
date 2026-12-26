// Where the sheet (bảng công tháng) and the punches say different things about a day, so that somebody can choose.
// Only what changes the công or the branch. Another hour is not asked: the punches say it best. No database here.
import type { DayFact } from './month.diff.js';

/** The punches of one person on one day. Hours "HH:MM", local time. */
export type PunchDay = { staffId: number; date: string; /** Of the first punch, as in daily.sql.ts. */ branchId: number; in: string | null; out: string | null };
/** off: a day off, yet they punched. no_punch: at work, yet no punch while that branch has punches. branch: punched at another branch. */
export type MachineWhy = 'off' | 'no_punch' | 'branch';
export type MachineDiff = { staffId: number; date: string; why: MachineWhy; punches: PunchDay | null };

export const dayKey = (staffId: number, date: string) => `${staffId}|${date}`;
export const branchDayKey = (branchId: number, date: string) => `${branchId}|${date}`;

/**
 * `sent`: the branch-days that have a punch of anybody (branchDayKey). Without one the machine of that branch sent nothing: no difference.
 * `today` and later are left out: the punches of a day are only complete when it is over.
 */
export function machineDiffs(marks: DayFact[], punches: PunchDay[], sent: ReadonlySet<string>, today: string): MachineDiff[] {
  const of = new Map(punches.map((p) => [dayKey(p.staffId, p.date), p]));
  return marks
    .filter((m) => m.date < today)
    .flatMap((m): MachineDiff[] => {
      const p = of.get(dayKey(m.staffId, m.date)) ?? null;
      const why: MachineWhy | null = p
        ? m.kind === 'off' ? 'off' : p.branchId !== m.branchId ? 'branch' : null
        : m.kind !== 'off' && sent.has(branchDayKey(m.branchId, m.date)) ? 'no_punch' : null;
      return why ? [{ staffId: m.staffId, date: m.date, why, punches: p }] : [];
    })
    .sort((x, y) => x.staffId - y.staffId || x.date.localeCompare(y.date));
}
