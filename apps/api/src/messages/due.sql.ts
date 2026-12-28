// The people a message may go to on one day, as one query. due.ts makes the final choice.
import { Prisma } from '../generated/prisma/client.js';
import { LATE_DAYS } from './due.js';

/** The tables, replaceable by fixed rows in the tests. */
export type DueSources = Record<'customer' | 'line' | 'page' | 'send' | 'stop', Prisma.Sql>;
export const DUE_TABLES: DueSources = {
  customer: Prisma.sql`core.customer`,
  line: Prisma.sql`core.ledger_line`,
  page: Prisma.sql`core.ledger_page`,
  send: Prisma.sql`core.message_send`,
  stop: Prisma.sql`core.message_stop`,
};

/**
 * Customers whose last approved repair is in one of `ranges` (at least one), as Visitor of due.ts. Not in it: people who asked to stop, and
 * people with a row for `day` already (sent, or taken off the list). Pages dated after `day` are misread and do not count.
 * Lines approved from `before` (the hour of sending) on wait for the next day: the list is fixed then, also when the app restarts in the middle.
 * `trial`: trial rows and real rows do not see each other, so a trial never stops a real message.
 */
export function visitorsSql(ranges: { from: string; to: string }[], day: string, before: number, trial: boolean, src: DueSources = DUE_TABLES): Prisma.Sql {
  const inRange = Prisma.join(ranges.map((r) => Prisma.sql`v.last BETWEEN ${r.from}::date AND ${r.to}::date`), ' OR ');
  return Prisma.sql`
    SELECT c.id AS "customerId", c.phone, to_char(v.last, 'YYYY-MM-DD') AS "lastRepair",
           ARRAY(SELECT DISTINCT s.message_id FROM ${src.send} s
                 WHERE s.phone = c.phone AND s.trial = ${trial} AND (s.repair_day = v.last OR s.send_day >= ${day}::date - ${LATE_DAYS}::int)
                 ORDER BY s.message_id) AS done
    FROM (
      SELECT l.customer_id, max(p.date) AS last
      FROM ${src.line} l
      JOIN ${src.page} p ON p.id = l.page_id
      WHERE l.status::text = 'confirmed' AND l.customer_id IS NOT NULL AND p.date <= ${day}::date AND l.confirmed_at < ${new Date(before)}
      GROUP BY l.customer_id
    ) v
    JOIN ${src.customer} c ON c.id = v.customer_id
    WHERE (${inRange})
      AND NOT EXISTS (SELECT 1 FROM ${src.stop} x WHERE x.phone = c.phone)
      AND NOT EXISTS (SELECT 1 FROM ${src.send} s WHERE s.phone = c.phone AND s.trial = ${trial} AND s.send_day = ${day}::date)
    ORDER BY c.id`;
}
