// One branch on Kinh doanh: its days and its months. Same rule as everywhere: only approved sổ thu lines are revenue.
import { Prisma } from '../generated/prisma/client.js';
import { hasBook, type Sources, TABLES } from './sales.sql.js';

/** The work on a sample line that stands for a whole day (packages/seed, WHOLE_DAY): its number of lines says nothing about customers. */
const WHOLE_DAY = 'Số mẫu cộng cả ngày';
const money = Prisma.sql`COALESCE(l.cash, 0) + COALESCE(l.transfer, 0)`;

/** `whole`: only a total was loaded for this day, so `visits` is not a number of customers. */
export type BranchDayRow = { date: string; code: string; revenue: number; visits: number; waiting: number; drafts: number; sample: boolean; whole: boolean };

export const branchDaysSql = (branchId: number, from: string, to: string, src: Sources = TABLES) => Prisma.sql`
  SELECT to_char(p.date, 'YYYY-MM-DD') AS date, b.code,
         COALESCE(sum(${money}) FILTER (WHERE l.status::text = 'confirmed'), 0)::float8 AS revenue,
         (count(l.id) FILTER (WHERE l.status::text = 'confirmed'))::int AS visits,
         COALESCE(sum(${money}) FILTER (WHERE l.status::text = 'draft'), 0)::float8 AS waiting,
         (count(l.id) FILTER (WHERE l.status::text = 'draft'))::int AS drafts,
         bool_or(p.photo_id IS NULL) AS sample,
         COALESCE(bool_or(p.photo_id IS NULL AND l.work = ${WHOLE_DAY}), false) AS whole
  FROM ${src.page} p
  JOIN ${src.branch} b ON b.id = p.branch_id
  LEFT JOIN ${src.line} l ON l.page_id = p.id
  WHERE p.branch_id = ${branchId} AND p.date BETWEEN ${from}::date AND ${to}::date
  GROUP BY p.date, b.code
  HAVING ${hasBook}
  ORDER BY p.date`;

export type BranchMonthRow = { month: string; revenue: number; days: number };

/** Every month up to `to` that has approved money. `days`: days with approved money. */
export const branchMonthsSql = (branchId: number, to: string, src: Sources = TABLES) => Prisma.sql`
  SELECT to_char(p.date, 'YYYY-MM') AS month, sum(${money})::float8 AS revenue, count(DISTINCT p.date)::int AS days
  FROM ${src.page} p
  JOIN ${src.line} l ON l.page_id = p.id AND l.status::text = 'confirmed'
  WHERE p.branch_id = ${branchId} AND p.date <= ${to}::date
  GROUP BY 1
  ORDER BY 1`;

export type BillDayRow = { id: number; date: string };
type BillSources = Pick<Sources, 'page' | 'line'> & { bill: Prisma.Sql };
const BILL_TABLES: BillSources = { ...TABLES, bill: Prisma.sql`core.repair_bill` };

/** The day a hóa đơn is shown under: of the sổ thu page a person or the check joined it to, once that line is approved; else the day read from the paper. */
const billDay = Prisma.sql`CASE WHEN l.status::text = 'confirmed' THEN COALESCE(p.date, b.date) ELSE b.date END`;
const billsOf = (branchId: number, src: BillSources) => Prisma.sql`
  FROM ${src.bill} b
  LEFT JOIN ${src.line} l ON l.id = b.line_id
  LEFT JOIN ${src.page} p ON p.id = l.page_id
  WHERE b.branch_id = ${branchId} AND b.status::text <> 'removed'`;

/** The hóa đơn of these days, newest first. `q`: digits look in number, plate and phone; words in number and name. */
export function billDaysSql(branchId: number, { from, to, q }: { from: string; to: string; q: string }, src: BillSources = BILL_TABLES) {
  const digits = /^[\d\s.-]+$/.test(q) ? q.replace(/\D/g, '') : '';
  const has = (column: Prisma.Sql, text: string) => Prisma.sql`strpos(lower(${column}), lower(${text})) > 0`;
  const found = !q ? Prisma.empty : digits ? Prisma.sql`AND (${has(Prisma.sql`b.serial`, digits)} OR ${has(Prisma.sql`b.plate`, digits)} OR ${has(Prisma.sql`b.phone`, digits)})` : Prisma.sql`AND (${has(Prisma.sql`b.serial`, q)} OR ${has(Prisma.sql`b.customer_name`, q)})`;
  return Prisma.sql`
  SELECT b.id, to_char(${billDay}, 'YYYY-MM-DD') AS date
  ${billsOf(branchId, src)} AND ${billDay} BETWEEN ${from}::date AND ${to}::date ${found}
  ORDER BY ${billDay} DESC, b.serial DESC, b.id DESC`;
}

/** No day from the paper, and none from the sổ thu either: they are in no month. */
export const undatedBillsSql = (branchId: number, src: BillSources = BILL_TABLES) => Prisma.sql`
  SELECT count(*)::int AS n ${billsOf(branchId, src)} AND ${billDay} IS NULL`;
