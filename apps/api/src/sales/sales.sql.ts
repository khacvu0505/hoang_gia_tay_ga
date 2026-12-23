// Doanh thu per branch and day, from the sổ thu only. A hóa đơn never adds money. Amounts in đồng.
import { Prisma } from '../generated/prisma/client.js';

/** The tables, replaceable by fixed rows in the tests. */
export type Sources = { page: Prisma.Sql; line: Prisma.Sql; branch: Prisma.Sql };
export const TABLES: Sources = { page: Prisma.sql`core.ledger_page`, line: Prisma.sql`core.ledger_line`, branch: Prisma.sql`core.branch` };

/** One row = this branch has a sổ thu page for this day. No row = "Chưa có sổ thu". */
export type DayRow = {
  date: string;
  code: string;
  revenue: number; // confirmed lines
  visits: number;
  waiting: number; // money on lines that still wait in Duyệt sổ thu
  sample: boolean; // at least one page without a photo: loaded as sample data
};

const money = Prisma.sql`COALESCE(l.cash, 0) + COALESCE(l.transfer, 0)`;

/**
 * The newest day that is over and has counted money: photos come at the end of the day, so today is never complete.
 * Today only when there is nothing older. A day in the future is a misread date.
 */
export const lastDaySql = (today: string, src: Sources = TABLES) => Prisma.sql`
  SELECT to_char(COALESCE(max(p.date) FILTER (WHERE p.date < ${today}::date), max(p.date)), 'YYYY-MM-DD') AS "lastDate"
  FROM ${src.page} p
  WHERE p.date <= ${today}::date AND EXISTS (SELECT 1 FROM ${src.line} l WHERE l.page_id = p.id AND l.status::text = 'confirmed')`;

/** From the 1st of the month of `lastDate` up to and including that day. */
export const daysSql = (lastDate: string, src: Sources = TABLES) => Prisma.sql`
  SELECT to_char(p.date, 'YYYY-MM-DD') AS date, b.code,
         COALESCE(sum(${money}) FILTER (WHERE l.status::text = 'confirmed'), 0)::float8 AS revenue,
         (count(l.id) FILTER (WHERE l.status::text = 'confirmed'))::int AS visits,
         COALESCE(sum(${money}) FILTER (WHERE l.status::text = 'draft'), 0)::float8 AS waiting,
         bool_or(p.photo_id IS NULL) AS sample
  FROM ${src.page} p
  JOIN ${src.branch} b ON b.id = p.branch_id
  LEFT JOIN ${src.line} l ON l.page_id = p.id
  WHERE p.date BETWEEN date_trunc('month', ${lastDate}::date)::date AND ${lastDate}::date
  GROUP BY p.date, b.code
  ORDER BY p.date, b.code`;

/** Everything that waits, whatever its day: a page whose day could not be read belongs to no day at all. */
export const waitingSql = (src: Sources = TABLES) => Prisma.sql`
  SELECT count(*)::int AS lines, COALESCE(sum(${money}), 0)::float8 AS money FROM ${src.line} l WHERE l.status::text = 'draft'`;
