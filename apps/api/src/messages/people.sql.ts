// Names and bikes for the lists of Nhắn tin khách. Phones leave the server partly hidden.
import { folded, needles } from '../customers/customers.sql.js';
import { Prisma } from '../generated/prisma/client.js';
import type { HistoryQuery } from './input.js';

export const HISTORY_PAGE = 50;
export const hidePhone = (phone: string) => `${phone.slice(0, 2)}•• ••• ${phone.slice(-3)}`;

/** How many customers had their last approved repair on which day: every number of the page comes from this. */
export const lastDaysSql = (today: string) => Prisma.sql`
  SELECT to_char(last, 'YYYY-MM-DD') AS day, count(*)::int AS people FROM (
    SELECT max(p.date) AS last FROM core.ledger_line l
    JOIN core.ledger_page p ON p.id = l.page_id
    JOIN core.customer c ON c.id = l.customer_id
    WHERE l.status = 'confirmed' AND p.date <= ${today}::date AND NOT EXISTS (SELECT 1 FROM core.message_stop x WHERE x.phone = c.phone)
    GROUP BY c.id
  ) v GROUP BY last`;

export type Person = { id: number; phone: string; name: string | null; bike: string | null; branch: string };
/** The newest approved line of each customer. */
export const personsSql = (ids: number[], day: string) => Prisma.sql`
  SELECT DISTINCT ON (c.id) c.id, c.phone, c.name, COALESCE(l.bike, v.bike) AS bike, b.name AS branch
  FROM core.customer c
  JOIN core.ledger_line l ON l.customer_id = c.id AND l.status = 'confirmed'
  JOIN core.ledger_page p ON p.id = l.page_id AND p.date <= ${day}::date
  JOIN core.branch b ON b.id = p.branch_id
  LEFT JOIN core.vehicle v ON v.id = l.vehicle_id
  WHERE c.id = ANY(${ids}::int[])
  ORDER BY c.id, p.date DESC, l.id DESC`;

export type SentState = 'sending' | 'sent' | 'delivered' | 'failed' | 'unknown';
export type SentRow = { id: number; day: string; at: Date; dayTotal: number; customerId: number | null; phone: string; name: string | null; template: string; state: SentState; reason: string | null };

/** Still "sending" after 10 minutes: the app stopped in between, nobody knows if it went out. */
const state = Prisma.sql`CASE WHEN s.state = 'sending' AND s.updated_at < now() - interval '10 minutes' THEN 'unknown' ELSE s.state::text END`;
const SHOW: Record<HistoryQuery['show'], Prisma.Sql> = {
  all: Prisma.sql`true`,
  arrived: Prisma.sql`x.state = 'delivered'`,
  waiting: Prisma.sql`x.state IN ('sending', 'sent')`,
  failed: Prisma.sql`x.state IN ('failed', 'unknown')`,
};

function found(q: string, trial: boolean): Prisma.Sql {
  const n = needles(q);
  const match = !n ? Prisma.empty : n.digits ? Prisma.sql`AND strpos(s.phone, ${n.digits}) > 0` : Prisma.sql`AND strpos(${folded(Prisma.sql`c.name`)}, ${n.name}) > 0`;
  return Prisma.sql`
    SELECT s.id, s.send_day, s.updated_at, s.phone, s.reason, c.id AS customer_id, c.name, m.template, ${state} AS state
    FROM core.message_send s
    JOIN core.customer_message m ON m.id = s.message_id
    LEFT JOIN core.customer c ON c.phone = s.phone
    WHERE s.trial = ${trial} AND s.state <> 'left_out' ${match}`;
}

export const historySql = ({ q, show, page }: HistoryQuery, trial: boolean) => Prisma.sql`
  SELECT x.id, to_char(x.send_day, 'YYYY-MM-DD') AS day, x.updated_at AS at, (count(*) OVER (PARTITION BY x.send_day))::int AS "dayTotal",
         x.customer_id AS "customerId", x.phone, x.name, x.template, x.state, x.reason
  FROM (${found(q, trial)}) x WHERE ${SHOW[show]}
  ORDER BY x.send_day DESC, x.id DESC LIMIT ${HISTORY_PAGE} OFFSET ${(page - 1) * HISTORY_PAGE}`;

export const historyCountsSql = (q: string, trial: boolean) => Prisma.sql`
  SELECT count(*)::int AS "all", (count(*) FILTER (WHERE ${SHOW.arrived}))::int AS arrived, (count(*) FILTER (WHERE ${SHOW.waiting}))::int AS waiting, (count(*) FILTER (WHERE ${SHOW.failed}))::int AS failed
  FROM (${found(q, trial)}) x`;
