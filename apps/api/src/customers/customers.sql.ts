// The customer list as one query, so searching and paging happen in the database: there will be thousands of customers.
import { Prisma } from '../generated/prisma/client.js';
import { fold } from '../dashboard/dashboard.service.js';

export const PAGE_SIZE = 20;
/** The tables, replaceable by fixed rows in the tests. */
export type Sources = { customer: Prisma.Sql; vehicle: Prisma.Sql; line: Prisma.Sql; page: Prisma.Sql };
export const TABLES: Sources = {
  customer: Prisma.sql`core.customer`,
  vehicle: Prisma.sql`core.vehicle`,
  line: Prisma.sql`core.ledger_line`,
  page: Prisma.sql`core.ledger_page`,
};

/** `bikes`: the type of each bike, in the same order as `plates`. No `id` and `phone`: visits without a phone, all of the one plate. */
export type CustomerRow = { id: number | null; phone: string | null; name: string | null; plates: string[]; bikes: (string | null)[]; visits: number; paid: number; lastVisit: string | null; total: number };

/** Search text → what to look for. A name matches without accents; digits match any part of a phone or a plate, spaces and dots ignored. */
export function needles(q: string): { name: string; digits: string } | null {
  const name = fold(q.slice(0, 100)).replace(/\s+/g, ' ');
  if (!name) return null;
  const digits = /^[\d\s.-]+$/.test(name) ? name.replace(/\D/g, '') : '';
  return { name, digits };
}

/** Same result as fold() in dashboard.service.ts. */
export const folded = (column: Prisma.Sql) => Prisma.sql`replace(lower(regexp_replace(normalize(${column}, NFD), '[\u0300-\u036f]', '', 'g')), 'đ', 'd')`;

const paid = Prisma.sql`COALESCE(sum(COALESCE(l.cash, 0) + COALESCE(l.transfer, 0)), 0)::float8`;

/**
 * Customers by phone, and approved lines without a phone as one row per plate (`id` and `phone` null). Newest visit first; a customer just
 * added by hand counts from today, so they are on top. Only confirmed lines are visits.
 */
export function customerListSql(q: string, page: number, src: Sources = TABLES): Prisma.Sql {
  const n = needles(q);
  const where = !n
    ? Prisma.empty
    : n.digits
      ? Prisma.sql`WHERE strpos(c.phone, ${n.digits}) > 0 OR EXISTS (SELECT 1 FROM ${src.vehicle} v WHERE v.customer_id = c.id AND strpos(v.plate, ${n.digits}) > 0)`
      : Prisma.sql`WHERE strpos(${folded(Prisma.sql`c.name`)}, ${n.name}) > 0`;
  // Nobody to find by name there.
  const plates = !n ? Prisma.empty : n.digits ? Prisma.sql`AND strpos(l.plate, ${n.digits}) > 0` : Prisma.sql`AND false`;
  return Prisma.sql`
    SELECT id, phone, name, plates, bikes, visits, paid, to_char(last, 'YYYY-MM-DD') AS "lastVisit", (count(*) OVER ())::int AS total
    FROM (
      SELECT c.id, c.phone, c.name,
             ARRAY(SELECT v.plate FROM ${src.vehicle} v WHERE v.customer_id = c.id ORDER BY v.id) AS plates,
             ARRAY(SELECT v.bike FROM ${src.vehicle} v WHERE v.customer_id = c.id ORDER BY v.id) AS bikes,
             count(l.id)::int AS visits, ${paid} AS paid, max(p.date) AS last,
             COALESCE(max(p.date), (c.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS day
      FROM ${src.customer} c
      LEFT JOIN ${src.line} l ON l.customer_id = c.id AND l.status::text = 'confirmed'
      LEFT JOIN ${src.page} p ON p.id = l.page_id
      ${where}
      GROUP BY c.id, c.phone, c.name, c.created_at
      UNION ALL
      SELECT NULL, NULL, NULL, ARRAY[l.plate], ARRAY[string_agg(DISTINCT l.bike, ', ')],
             count(*)::int, ${paid}, max(p.date), max(p.date)
      FROM ${src.line} l
      JOIN ${src.page} p ON p.id = l.page_id
      WHERE l.status::text = 'confirmed' AND l.customer_id IS NULL AND l.plate IS NOT NULL ${plates}
      GROUP BY l.plate
    ) x
    ORDER BY day DESC NULLS LAST, id DESC NULLS LAST, plates
    LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`;
}
