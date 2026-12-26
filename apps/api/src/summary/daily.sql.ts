// Daily attendance summary, written as SQL so the numbers come from one place.
// The SELECTs read from seven "source" CTEs. In the app they read core.* tables; in tests they read
// VALUES lists, so the same SQL can be checked with read-only queries.
import { Prisma } from '../generated/prisma/client.js';

export const TZ = 'Asia/Ho_Chi_Minh';

export type Range = { from: string; to: string };

export type Sources = { staff: Prisma.Sql; move: Prisma.Sql; branch: Prisma.Sql; punch: Prisma.Sql; rule: Prisma.Sql; closure: Prisma.Sql; mark: Prisma.Sql };

export const TABLE_SOURCES: Sources = {
  staff: Prisma.sql`SELECT id, branch_id, start_date, end_date FROM core.staff`,
  move: Prisma.sql`SELECT staff_id, from_branch_id, date FROM core.staff_move`,
  branch: Prisma.sql`SELECT id FROM core.branch`,
  punch: Prisma.sql`SELECT staff_id, branch_id, punch_at, type::text AS type FROM core.punch`,
  rule: Prisma.sql`SELECT branch_id, late_after, grace_min, early_before, valid_from, valid_to FROM core.rule`,
  closure: Prisma.sql`SELECT branch_id, date_from, date_to, reason FROM core.branch_closure`,
  mark: Prisma.sql`SELECT staff_id, date, kind::text AS kind, grid_branch_id, branch_id, late_at, choice::text AS choice, file_id IS NULL AS by_hand FROM core.day_mark`,
};

/** What a mark `k` says about its day. Somebody chose the punches ("Theo máy") → it says nothing. */
export const MARK_KIND = Prisma.sql`CASE WHEN k.choice::text IS DISTINCT FROM 'machine' THEN k.kind::text END`;
/** Somebody chose the sheet or typed the day → the mark `k` says at which branch it was, not the first punch. */
export const MARK_SAYS_BRANCH = Prisma.sql`COALESCE(k.choice::text IN ('sheet', 'fixed') AND k.kind::text <> 'off', false)`;

/**
 * Rules, per person per work day (all times local, Asia/Ho_Chi_Minh):
 * - Who is expected: staff between their first and last working day (both counted, empty = no limit). A punch outside those
 *   days still counts, so data is never hidden.
 * - Home branch: the branch that day. Before a move (core.staff_move) it is the branch the person moved from.
 * - Rule: the staff's home-branch rule valid that day wins; else the global rule (branch_id NULL); newest valid_from first.
 * - absent: no punch at all that day.
 * - late: first "in" is after late_after + grace (07:30:00 sharp is on time). late_min counts from late_after, rounded up.
 * - early: last "out" is before early_before. early_min rounded up.
 * - missing_out: has an "in" but no "out".
 * - Shops open every day (client, 20/12). A day with no punch at all in the whole company (Tết, a holiday, or no file
 *   yet) gets no rows: it is "no data", not "everyone absent".
 * - Branch closures (Lịch nghỉ chi nhánh, branch_id NULL = every branch): on a closed branch-day its staff get no row
 *   (not absent), even if someone punched; the branch row says "closed" with the reason and how many staff punched.
 *   Except who helped that day at another branch that was open: that day counts, for their own branch as always.
 * - A day with only an "out" counts as present and on time (rare; ask the client).
 * - Marks of the monthly grid (bảng công, core.day_mark): punches say when someone came, the mark says what the day counts for.
 *   off without punches → "off": not absent, not in staff_total. off with punches → came, counted in off_punched.
 *   full / half without punches → came, no hour known, unless the grid wrote the hour (late_at).
 *   half → never late or early: the grid does not say which half.
 *   A branch that sent only its grid: someone who is not in it gets no row (not known), instead of absent.
 * - Where the two differ somebody may have chosen (core.day_mark.choice); empty = the rules above.
 *   sheet / fixed: the mark decides day off and branch, the punches only give the hour. off → "off", as if nobody punched.
 *   fixed with an hour: that hour beats the punch. fixed: nobody has to look for the missing "out" any more.
 *   machine: as if the mark said nothing. Without punches → absent.
 * - A day that was only typed in the app (by_hand) is no grid: the branch has not sent its day, the others there stay unknown.
 * Staff with no rule for a day get no row.
 */
function ctes(r: Range, src: Sources): Prisma.Sql {
  return Prisma.sql`
  staff_src AS (${src.staff}),
  move_src AS (${src.move}),
  branch_src AS (${src.branch}),
  punch_src AS (${src.punch}),
  rule_src AS (${src.rule}),
  closure_src AS (${src.closure}),
  mark_src AS (SELECT * FROM (${src.mark}) m WHERE m.date BETWEEN ${r.from}::date AND ${r.to}::date),
  day_punch AS (
    SELECT staff_id,
           (punch_at AT TIME ZONE ${TZ})::date AS date,
           min(punch_at) FILTER (WHERE type = 'in') AS first_in,
           max(punch_at) FILTER (WHERE type = 'out') AS last_out,
           (array_agg(branch_id ORDER BY punch_at))[1] AS branch_id
    FROM punch_src
    WHERE punch_at >= (${r.from}::date::timestamp AT TIME ZONE ${TZ})
      AND punch_at <  ((${r.to}::date + 1)::timestamp AT TIME ZONE ${TZ})
    GROUP BY 1, 2
  ),
  punch_branch AS (
    SELECT DISTINCT branch_id, (punch_at AT TIME ZONE ${TZ})::date AS date
    FROM punch_src
    WHERE punch_at >= (${r.from}::date::timestamp AT TIME ZONE ${TZ})
      AND punch_at <  ((${r.to}::date + 1)::timestamp AT TIME ZONE ${TZ})
  ),
  grid_branch AS (SELECT DISTINCT grid_branch_id AS branch_id, date FROM mark_src WHERE NOT by_hand),
  days AS (
    SELECT d::date AS date
    FROM generate_series(${r.from}::date, ${r.to}::date, interval '1 day') AS d
    WHERE EXISTS (SELECT 1 FROM day_punch p WHERE p.date = d::date)
       OR EXISTS (SELECT 1 FROM mark_src m WHERE m.date = d::date)
  ),
  staff_day AS (
    SELECT d.date, s.id AS staff_id,
           COALESCE((
             SELECT m.from_branch_id FROM move_src m WHERE m.staff_id = s.id AND m.date > d.date ORDER BY m.date LIMIT 1
           ), s.branch_id) AS branch_id,
           CASE WHEN p.staff_id IS NOT NULL AND NOT ${MARK_SAYS_BRANCH} THEN p.branch_id WHEN ${MARK_KIND} <> 'off' THEN k.branch_id END AS worked,
           p.staff_id IS NOT NULL AS has_punch,
           k.staff_id IS NOT NULL AS in_grid,
           ${MARK_KIND} AS mark,
           COALESCE(CASE WHEN k.choice = 'fixed' AND k.kind = 'full' THEN (d.date + k.late_at::time) AT TIME ZONE ${TZ} END, p.first_in, CASE WHEN ${MARK_KIND} IS NOT NULL THEN (d.date + k.late_at::time) AT TIME ZONE ${TZ} END) AS first_in,
           p.last_out,
           (p.first_in IS NOT NULL AND p.last_out IS NULL AND k.choice IS DISTINCT FROM 'fixed') AS missing_out
    FROM days d
    CROSS JOIN staff_src s
    LEFT JOIN mark_src k ON k.staff_id = s.id AND k.date = d.date
    LEFT JOIN day_punch p ON p.staff_id = s.id AND p.date = d.date
      AND NOT COALESCE(k.choice IN ('sheet', 'fixed') AND k.kind = 'off', false)
    WHERE p.staff_id IS NOT NULL OR k.staff_id IS NOT NULL
       OR ((s.start_date IS NULL OR s.start_date <= d.date) AND (s.end_date IS NULL OR s.end_date >= d.date))
  ),
  base AS (
    SELECT s.date, s.staff_id, s.branch_id,
           s.has_punch, s.in_grid, s.mark, s.first_in, s.last_out, s.missing_out,
           s.mark IS DISTINCT FROM 'half' AS timed,
           s.first_in AT TIME ZONE ${TZ} AS in_local,
           s.last_out AT TIME ZONE ${TZ} AS out_local,
           s.date + rl.late_after::time AS late_from,
           s.date + rl.late_after::time + make_interval(mins => rl.grace_min) AS late_line,
           s.date + rl.early_before::time AS early_line
    FROM staff_day s
    JOIN LATERAL (
      SELECT * FROM rule_src x
      WHERE (x.branch_id = s.branch_id OR x.branch_id IS NULL)
        AND x.valid_from <= s.date
        AND (x.valid_to IS NULL OR x.valid_to >= s.date)
      ORDER BY x.branch_id NULLS LAST, x.valid_from DESC
      LIMIT 1
    ) rl ON true
    WHERE (
      NOT EXISTS (SELECT 1 FROM closure_src c WHERE (c.branch_id = s.branch_id OR c.branch_id IS NULL) AND s.date BETWEEN c.date_from AND c.date_to)
      OR (s.worked <> s.branch_id AND NOT EXISTS (SELECT 1 FROM closure_src c WHERE (c.branch_id = s.worked OR c.branch_id IS NULL) AND s.date BETWEEN c.date_from AND c.date_to))
    )
    AND (s.has_punch OR s.in_grid
      OR NOT EXISTS (SELECT 1 FROM grid_branch g WHERE g.branch_id = s.branch_id AND g.date = s.date)
      OR EXISTS (SELECT 1 FROM punch_branch g WHERE g.branch_id = s.branch_id AND g.date = s.date))
  ),
  att AS (
    SELECT date, staff_id, branch_id, first_in, last_out,
      CASE WHEN NOT has_punch AND mark = 'off' THEN 'off'
           WHEN NOT has_punch AND mark IS NULL THEN 'absent'
           WHEN timed AND in_local > late_line THEN 'late'
           ELSE 'on_time' END AS status,
      CASE WHEN timed AND in_local > late_line THEN ceil(extract(epoch FROM in_local - late_from) / 60)::int ELSE 0 END AS late_min,
      CASE WHEN timed AND out_local < early_line THEN ceil(extract(epoch FROM early_line - out_local) / 60)::int ELSE 0 END AS early_min,
      missing_out,
      (has_punch AND mark = 'off') AS off_punched
    FROM base
  )`;
}

export const ATTENDANCE_COLUMNS = Prisma.raw(
  'date, staff_id, branch_id, first_in, last_out, status, late_min, early_min, missing_out',
);

/** One row per staff per work day. `status` is text here; attendanceInsert turns it into the enum. */
export function attendanceSelect(r: Range, src: Sources = TABLE_SOURCES): Prisma.Sql {
  return Prisma.sql`WITH ${ctes(r, src)}
  SELECT ${ATTENDANCE_COLUMNS} FROM att ORDER BY date, staff_id`;
}

export function attendanceInsert(r: Range): Prisma.Sql {
  return Prisma.sql`INSERT INTO mart.daily_attendance (${ATTENDANCE_COLUMNS})
  SELECT date, staff_id, branch_id, first_in, last_out, status::mart."DayStatus", late_min, early_min, missing_out
  FROM (${attendanceSelect(r)}) a`;
}

export const BRANCH_COLUMNS = Prisma.raw(
  'date, branch_id, staff_total, present, late, absent, early, missing_out, source_status, closed_reason, closed_punch_staff, off, off_punched',
);

/**
 * One row per branch per work day. source_status:
 * - 'closed' when a closure covers that branch and day (its own closure wins over an all-branches one for the reason);
 *   closed_punch_staff = how many staff punched there anyway, so the page can warn;
 * - 'received' when any punch happened at that branch that day, or the monthly grid has rows of the branch itself
 *   (someone of another branch marked as working here does not make it received);
 * - else 'missing' (data not sent yet: the dashboard shows "chưa nhận" instead of a wall of "absent").
 */
export function branchSelect(r: Range, src: Sources = TABLE_SOURCES): Prisma.Sql {
  return Prisma.sql`WITH ${ctes(r, src)}
  SELECT d.date, b.id AS branch_id,
    count(*) FILTER (WHERE a.status <> 'off')::int AS staff_total,
    count(*) FILTER (WHERE a.status IN ('on_time', 'late'))::int AS present,
    count(*) FILTER (WHERE a.status = 'late')::int AS late,
    count(*) FILTER (WHERE a.status = 'absent')::int AS absent,
    count(*) FILTER (WHERE a.early_min > 0)::int AS early,
    count(*) FILTER (WHERE a.missing_out)::int AS missing_out,
    CASE WHEN cl.closed THEN 'closed'
         WHEN EXISTS (SELECT 1 FROM punch_branch p WHERE p.branch_id = b.id AND p.date = d.date)
           OR EXISTS (SELECT 1 FROM grid_branch g WHERE g.branch_id = b.id AND g.date = d.date) THEN 'received'
         ELSE 'missing' END AS source_status,
    cl.reason AS closed_reason,
    CASE WHEN cl.closed THEN (
      SELECT count(DISTINCT p.staff_id) FROM punch_src p
      WHERE p.branch_id = b.id AND (p.punch_at AT TIME ZONE ${TZ})::date = d.date
    ) ELSE 0 END::int AS closed_punch_staff,
    count(*) FILTER (WHERE a.status = 'off')::int AS off,
    count(*) FILTER (WHERE a.off_punched)::int AS off_punched
  FROM days d
  CROSS JOIN branch_src b
  LEFT JOIN LATERAL (
    SELECT true AS closed, c.reason FROM closure_src c
    WHERE (c.branch_id = b.id OR c.branch_id IS NULL) AND d.date BETWEEN c.date_from AND c.date_to
    ORDER BY c.branch_id NULLS LAST, c.date_from DESC
    LIMIT 1
  ) cl ON true
  LEFT JOIN att a ON a.date = d.date AND a.branch_id = b.id
  GROUP BY d.date, b.id, cl.closed, cl.reason
  ORDER BY d.date, b.id`;
}
