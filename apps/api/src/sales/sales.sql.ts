// Doanh thu per branch and day, from the sổ thu only. A hóa đơn never adds money. Amounts in đồng.
import { Prisma } from '../generated/prisma/client.js';
import { barsOf, type Period, type PeriodKey } from './periods.js';

/** The tables, replaceable by fixed rows in the tests. */
export type Sources = { page: Prisma.Sql; line: Prisma.Sql; branch: Prisma.Sql };
export const TABLES: Sources = { page: Prisma.sql`core.ledger_page`, line: Prisma.sql`core.ledger_line`, branch: Prisma.sql`core.branch` };

/** One row = this branch has a sổ thu page for this day. No row = "Chưa có sổ thu", also when every line of its pages was removed (`hasBook`). */
export type DayRow = {
  date: string;
  code: string;
  revenue: number; // confirmed lines
  visits: number;
  waiting: number; // money on lines that still wait in Duyệt sổ thu
  drafts: number; // those lines; also the ones without an amount that could be read
  sample: boolean; // at least one page without a photo: loaded as sample data
};

/** Every line still waits: there is a sổ thu, but no revenue to speak of yet. */
export const onlyWaits = (r: Pick<DayRow, 'visits' | 'drafts'>) => r.visits === 0 && r.drafts > 0;

const money = Prisma.sql`COALESCE(l.cash, 0) + COALESCE(l.transfer, 0)`;

/**
 * For HAVING, over pages left-joined to their lines. A page whose lines were ALL removed was a mistake (sent twice, wrong day), so it says nothing about the day.
 * A page without any line stays: nobody came that day.
 */
export const hasBook = Prisma.sql`bool_or(l.status::text IS DISTINCT FROM 'removed')`;

/**
 * The newest day that is over and has counted money: photos come at the end of the day, so today is never complete.
 * Today only when there is nothing older. A day in the future is a misread date.
 */
export const lastDaySql = (today: string, src: Sources = TABLES) => Prisma.sql`
  SELECT to_char(COALESCE(max(p.date) FILTER (WHERE p.date < ${today}::date), max(p.date)), 'YYYY-MM-DD') AS "lastDate"
  FROM ${src.page} p
  WHERE p.date <= ${today}::date AND EXISTS (SELECT 1 FROM ${src.line} l WHERE l.page_id = p.id AND l.status::text = 'confirmed')`;

/** From the 1st of the month of `lastDate` up to and including that day. */
export const daysSql = (lastDate: string, src: Sources = TABLES) => rowsSql(Prisma.sql`p.date BETWEEN date_trunc('month', ${lastDate}::date)::date AND ${lastDate}::date`, src);
/** The four weeks before that month: any day of it can then be put next to the same weekday of the weeks before. */
export const earlierSql = (lastDate: string, src: Sources = TABLES) =>
  rowsSql(Prisma.sql`p.date >= date_trunc('month', ${lastDate}::date)::date - 28 AND p.date < date_trunc('month', ${lastDate}::date)::date`, src);

/** One day only. */
export const oneDaySql = (date: string, src: Sources = TABLES) => rowsSql(Prisma.sql`p.date = ${date}::date`, src);

const rowsSql = (when: Prisma.Sql, src: Sources) => Prisma.sql`
  SELECT to_char(p.date, 'YYYY-MM-DD') AS date, b.code,
         COALESCE(sum(${money}) FILTER (WHERE l.status::text = 'confirmed'), 0)::float8 AS revenue,
         (count(l.id) FILTER (WHERE l.status::text = 'confirmed'))::int AS visits,
         COALESCE(sum(${money}) FILTER (WHERE l.status::text = 'draft'), 0)::float8 AS waiting,
         (count(l.id) FILTER (WHERE l.status::text = 'draft'))::int AS drafts,
         bool_or(p.photo_id IS NULL) AS sample
  FROM ${src.page} p
  JOIN ${src.branch} b ON b.id = p.branch_id
  LEFT JOIN ${src.line} l ON l.page_id = p.id
  WHERE ${when}
  GROUP BY p.date, b.code
  HAVING ${hasBook}
  ORDER BY p.date, b.code`;

/** Everything that waits, whatever its day: a page whose day could not be read belongs to no day at all. */
export const waitingSql = (src: Sources = TABLES) => Prisma.sql`
  SELECT count(*)::int AS lines, COALESCE(sum(${money}), 0)::float8 AS money FROM ${src.line} l WHERE l.status::text = 'draft'`;

/** One branch in one column of one period (`bar` -1: days that have no day before). Money is compared only over the days this branch has a sổ thu for in both periods. */
export type CompareRow = {
  key: PeriodKey;
  bar: number;
  code: string;
  total: number; // every day of this period
  days: number;
  now: number; // only the days that have a matching day in the period before
  before: number; // those matching days
  matched: number;
};

/** A day whose lines all still wait is not known yet, so it is left out instead of counting as 0. */
export const compareSql = (periods: Period[], src: Sources = TABLES) => {
  const sides = periods.flatMap((p) => {
    const { barOfPair } = barsOf(p);
    return p.pairs.flatMap(({ date, before }, no) => [{ key: p.key, bar: barOfPair[no], no, date, now: true }, ...(before ? [{ key: p.key, bar: barOfPair[no], no, date: before, now: false }] : [])]);
  });
  const all = sides.map((x) => x.date).sort();
  // Both days of a pair are found in one join and put side by side by grouping. Joining the days to themselves took 14 seconds for two years.
  return Prisma.sql`
  WITH side AS (
    SELECT * FROM unnest(${sides.map((x) => x.key)}::text[], ${sides.map((x) => x.bar)}::int[], ${sides.map((x) => x.no)}::int[], ${sides.map((x) => x.date)}::text[]::date[], ${sides.map((x) => x.now)}::bool[]) AS t(key, bar, no, date, now)
  ), day AS (
    SELECT p.branch_id, p.date, COALESCE(sum(${money}) FILTER (WHERE l.status::text = 'confirmed'), 0) AS money
    FROM ${src.page} p LEFT JOIN ${src.line} l ON l.page_id = p.id
    WHERE p.date BETWEEN ${all[0]}::date AND ${all.at(-1)}::date
    GROUP BY p.branch_id, p.date
    HAVING count(*) FILTER (WHERE l.status::text = 'confirmed') > 0 OR (count(*) FILTER (WHERE l.status::text = 'draft') = 0 AND ${hasBook})
  ), pair AS (
    SELECT s.key, s.bar, s.no, d.branch_id, max(d.money) FILTER (WHERE s.now) AS now, max(d.money) FILTER (WHERE NOT s.now) AS before
    FROM side s JOIN day d ON d.date = s.date
    GROUP BY s.key, s.bar, s.no, d.branch_id
  )
  SELECT t.key, t.bar, b.code, sum(t.now)::float8 AS total, count(t.now)::int AS days,
         COALESCE(sum(t.now) FILTER (WHERE t.before IS NOT NULL), 0)::float8 AS now,
         COALESCE(sum(t.before) FILTER (WHERE t.now IS NOT NULL), 0)::float8 AS before,
         (count(*) FILTER (WHERE t.now IS NOT NULL AND t.before IS NOT NULL))::int AS matched
  FROM pair t JOIN ${src.branch} b ON b.id = t.branch_id
  GROUP BY t.key, t.bar, b.code
  HAVING count(t.now) > 0
  ORDER BY t.key, b.code, t.bar`;
};
