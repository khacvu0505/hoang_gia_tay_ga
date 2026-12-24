// The history of looking for photos on Drive: when is a scan due, which one never ran, and since when a branch is away. No database here.
import { vnDay } from '../reports/schedule.js';

/** For late ones a second time (user, 22/12). */
export const TIMES = ['00:30', '07:00'];
export const HISTORY_DAYS = 14;
const DAY = 86_400_000;
/** A scan that is due may still be on its way, or in its second try. */
const GRACE = 10 * 60_000;

/** `away`: the whole folder of this branch (its id) could not be opened. Otherwise it is about one file or folder inside. */
export type Problem = { branch: string; file: string | null; why: string; away?: number };
export type ScanRow = { plan: string | null; startedAt: Date; tries: number; folders: number; added: number; problems: unknown; readProblem: string | null };

const slotsOf = (day: number) => TIMES.map((time) => ({ time, at: new Date(`${vnDay(day)}T${time}:00+07:00`) }));
/** The last planned time of today that has come. */
export const lastSlot = (now: number) => slotsOf(now).findLast((s) => s.at.getTime() <= now) ?? null;

export const problemsOf = (r: Pick<ScanRow, 'problems'>) => r.problems as Problem[];

/** Newest first, with the planned ones that never ran. Nothing is said about the time before the very first scan. */
export function history(rows: ScanRow[], first: Date | null, now: number) {
  const done = rows.map((r) => ({ at: r.startedAt, auto: r.plan !== null, missed: false, tries: r.tries, added: r.added, problems: problemsOf(r), readProblem: r.readProblem }));
  if (!first) return done;
  const slots = Array.from({ length: HISTORY_DAYS }, (_, i) => slotsOf(now - (HISTORY_DAYS - 1 - i) * DAY)).flat();
  const missed = slots
    .filter((s, i) => {
      const from = s.at.getTime();
      const to = slots[i + 1]?.at.getTime() ?? Infinity;
      return from > first.getTime() && from < now - GRACE && !rows.some((r) => r.startedAt.getTime() >= from && r.startedAt.getTime() < to);
    })
    .map((s) => ({ at: s.at, auto: true, missed: true, tries: 0, added: 0, problems: [] as Problem[], readProblem: null }));
  return [...done, ...missed].sort((a, b) => b.at.getTime() - a.at.getTime());
}

/** Branches away in the newest scan (`rows` newest first), and since when without a break. One store, or all. */
export function awayNow(rows: ScanRow[], store?: number): { since: Date; codes: string[]; all: boolean; why: string } | null {
  if (!rows.length) return null;
  const away = problemsOf(rows[0]).filter((p) => p.away !== undefined && (store === undefined || p.away === store));
  if (!away.length) return null;
  const since = away.map((a) => {
    const back = rows.findIndex((r) => !problemsOf(r).some((p) => p.away === a.away));
    return rows[(back < 0 ? rows.length : back) - 1].startedAt.getTime();
  });
  return { since: new Date(Math.min(...since)), codes: away.map((a) => a.branch), all: store !== undefined || away.length === rows[0].folders, why: away[0].why };
}
