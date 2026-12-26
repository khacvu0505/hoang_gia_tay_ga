// The report of one month: what each person's days add up to. Same facts as the day page (mart.*), one line per person.
import { Prisma } from '../generated/prisma/client.js';
import { MARK_KIND, MARK_SAYS_BRANCH, TZ } from '../summary/daily.sql.js';

export type MonthPerson = {
  staffId: number;
  code: string;
  name: string;
  /** The own branch; two when the person moved during the month. */
  branches: string;
  /** Days that count: 1, half a day 0,5. The ones at another branch are in it. */
  work: number;
  /** Part of `work` done at other branches, and where: helping out does not change the own branch. */
  away: number;
  awayAt: { code: string; days: number }[];
  half: number;
  off: number;
  late: number;
  absent: number;
  /** No punch while the own branch has not sent that day: nobody knows. */
  noData: number;
};
/** Someone of another branch who worked here. */
export type Helper = { staffId: number; code: string; name: string; branch: string; days: number };
export type MonthReport = { month: string; people: MonthPerson[]; helpers: Helper[]; /** Days that are over and have no data at all, for the branch or the whole company. */ emptyDays: string[] };

export const MONTH_TABLES = {
  attendance: Prisma.sql`mart.daily_attendance`, day: Prisma.sql`mart.daily_branch`, mark: Prisma.sql`core.day_mark`,
  punch: Prisma.sql`core.punch`, staff: Prisma.sql`core.staff`, branch: Prisma.sql`core.branch`,
};
type Tables = typeof MONTH_TABLES;

/** One row per person and day. `worked`: where the person was: what somebody chose, else the first punch says it best, then the grid, else the own branch. */
const facts = (from: string, to: string, t: Tables) => Prisma.sql`
  facts AS (
    SELECT a.staff_id, a.date, a.branch_id AS home, a.status::text AS status, ${MARK_KIND} AS mark, COALESCE(d.source_status, 'missing') AS sent,
           CASE WHEN a.status::text NOT IN ('on_time', 'late') THEN 0 WHEN ${MARK_KIND} = 'half' THEN 0.5 ELSE 1 END AS work,
           COALESCE(CASE WHEN ${MARK_SAYS_BRANCH} THEN k.branch_id END, p.branch_id, k.branch_id, a.branch_id) AS worked
    FROM ${t.attendance} a
    LEFT JOIN ${t.day} d ON d.date = a.date AND d.branch_id = a.branch_id
    LEFT JOIN ${t.mark} k ON k.staff_id = a.staff_id AND k.date = a.date
    LEFT JOIN LATERAL (
      SELECT x.branch_id FROM ${t.punch} x
      WHERE x.staff_id = a.staff_id AND x.punch_at >= (a.date::timestamp AT TIME ZONE ${TZ}) AND x.punch_at < ((a.date + 1)::timestamp AT TIME ZONE ${TZ})
      ORDER BY x.punch_at LIMIT 1
    ) p ON true
    WHERE a.date BETWEEN ${from}::date AND ${to}::date
  )`;

/** `branchId`: only the days the person belonged to that branch. */
export const monthPeopleSql = (from: string, to: string, branchId: number | null, t: Tables = MONTH_TABLES) => Prisma.sql`
  WITH ${facts(from, to, t)},
  own AS (SELECT * FROM facts WHERE ${branchId}::int IS NULL OR home = ${branchId}::int),
  away AS (
    SELECT staff_id, sum(days)::float8 AS days, json_agg(json_build_object('code', code, 'days', days::float8) ORDER BY days DESC, code) AS at
    FROM (
      SELECT o.staff_id, b.code, sum(o.work) AS days FROM own o JOIN ${t.branch} b ON b.id = o.worked
      WHERE o.work > 0 AND o.worked <> o.home GROUP BY o.staff_id, b.code
    ) x GROUP BY staff_id
  )
  SELECT o.staff_id AS "staffId", s.code, s.name, string_agg(DISTINCT b.code, ', ' ORDER BY b.code) AS branches,
         sum(o.work)::float8 AS work, COALESCE(max(w.days), 0)::float8 AS away, COALESCE((SELECT x.at FROM away x WHERE x.staff_id = o.staff_id), '[]'::json) AS "awayAt",
         count(*) FILTER (WHERE o.work = 0.5)::int AS half,
         count(*) FILTER (WHERE o.status = 'off')::int AS off,
         count(*) FILTER (WHERE o.status = 'late')::int AS late,
         count(*) FILTER (WHERE o.status = 'absent' AND o.sent <> 'missing')::int AS absent,
         count(*) FILTER (WHERE o.status = 'absent' AND o.sent = 'missing')::int AS "noData"
  FROM own o
  JOIN ${t.staff} s ON s.id = o.staff_id
  JOIN ${t.branch} b ON b.id = o.home
  LEFT JOIN away w ON w.staff_id = o.staff_id
  GROUP BY o.staff_id, s.code, s.name
  ORDER BY min(b.code), s.code`;

export const monthHelpersSql = (from: string, to: string, branchId: number, t: Tables = MONTH_TABLES) => Prisma.sql`
  WITH ${facts(from, to, t)}
  SELECT f.staff_id AS "staffId", s.code, s.name, string_agg(DISTINCT b.code, ', ' ORDER BY b.code) AS branch, sum(f.work)::float8 AS days
  FROM facts f
  JOIN ${t.staff} s ON s.id = f.staff_id
  JOIN ${t.branch} b ON b.id = f.home
  WHERE f.worked = ${branchId}::int AND f.home <> ${branchId}::int AND f.work > 0
  GROUP BY f.staff_id, s.code, s.name
  ORDER BY s.code`;
