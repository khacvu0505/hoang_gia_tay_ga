// A person's branch on a day. core.staff has the newest branch, and a move can be written down before its day comes: so "now" is asked for with a date.
import { Prisma } from '../generated/prisma/client.js';

type Moves<B> = { branch: B; moves: { date: Date; fromBranch: B }[] };

/** `next`: the move that comes after that day. Same rule as the daily summary: before a move, the person is at the branch it goes from. */
export function branchOn<B>({ branch, moves }: Moves<B>, day: string): { now: B; next: { date: string; branch: B } | null } {
  const later = moves
    .map((m) => ({ date: m.date.toISOString().slice(0, 10), from: m.fromBranch }))
    .filter((m) => m.date > day)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!later.length) return { now: branch, next: null };
  return { now: later[0].from, next: { date: later[0].date, branch: later[1]?.from ?? branch } };
}

/** core.staff with the branch of that day, for a FROM. */
export const staffOn = (day: string) => Prisma.sql`(
  SELECT p.id, p.end_date,
         COALESCE((SELECT m.from_branch_id FROM core.staff_move m WHERE m.staff_id = p.id AND m.date > ${day}::date ORDER BY m.date LIMIT 1), p.branch_id) AS branch_id
  FROM core.staff p)`;
