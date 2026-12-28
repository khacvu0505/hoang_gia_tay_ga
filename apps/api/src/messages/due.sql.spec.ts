// The query of Marketing on fixed rows: nothing is read from or written to the tables. Needs the local DB.
import 'dotenv/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { atHour, type Visitor } from './due.js';
import { type DueSources, visitorsSql } from './due.sql.js';

let prisma: PrismaService | undefined;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.searchParams.set('options', '-c default_transaction_read_only=on');
  process.env.DATABASE_URL = url.toString();
  prisma = new PrismaService();
  const [t] = await prisma.$queryRaw<{ ro: string }[]>`SELECT current_setting('default_transaction_read_only') AS ro`;
  if (t.ro !== 'on') prisma = undefined;
} catch {
  prisma = undefined;
}

const table = (cols: string, values: string) => Prisma.raw(`(SELECT * FROM (VALUES ${values}) x(${cols}))`);
const ROWS: DueSources = {
  customer: table('id, phone', `(1, '01'), (2, '02'), (3, '03'), (4, '04'), (5, '05'), (6, '06'), (7, '07'), (8, '08'), (9, '09')`),
  page: table('id, date', `(1, '2026-12-28'::date), (2, '2026-12-20'), (3, '2026-06-29'), (4, '2027-12-28'), (5, NULL)`),
  // 1: came twice, the last counts · 2: only a draft on 28/12 · 3: six months ago · 4: a page read as 2027 · 5: had message 9 for this repair
  // 6: asked to stop · 7: taken off the list of 29/12 · 8: approved at 9:00, too late for that day · 9: a second before
  line: table('customer_id, page_id, status, confirmed_at', [[1, 2], [1, 1], [2, 2], [2, 1, 'draft'], [3, 3], [4, 1], [4, 4], [4, 5], [5, 1], [6, 1], [7, 1], ['NULL', 1], [8, 1, 'confirmed', '2026-12-29T09:00:00+07:00'], [9, 1, 'confirmed', '2026-12-29T08:59:59+07:00']].map(([c, p, s = 'confirmed', at = '2026-12-28T20:00:00+07:00']) => `(${c}, ${p}, '${s}', ${s === 'draft' ? 'NULL' : `'${at}'`}::timestamptz)`).join()),
  send: table('message_id, phone, repair_day, send_day, trial', `(9, '05', '2026-12-28'::date, '2026-12-01'::date, false), (8, '05', '2026-12-25', '2026-12-26', false), (7, '05', '2026-12-20', '2026-12-25', false), (9, '01', '2026-12-28', '2026-12-29', true), (9, '07', '2026-12-28', '2026-12-29', false)`),
  stop: table('phone', `('06')`),
};
const YESTERDAY = { from: '2026-12-28', to: '2026-12-28' };

describe.skipIf(!prisma)('who may get a message on 29/12 (read-only)', () => {
  afterAll(() => prisma?.$disconnect());
  const ask = (ranges: { from: string; to: string }[], trial = false, before = atHour('2026-12-29', 9)) => prisma!.$queryRaw<Visitor[]>(visitorsSql(ranges, '2026-12-29', before, trial, ROWS));

  it('by the last approved repair; without people who stopped or were taken off that day', async () => {
    expect(await ask([YESTERDAY])).toEqual([
      { customerId: 1, phone: '01', lastRepair: '2026-12-28', done: [] },
      { customerId: 4, phone: '04', lastRepair: '2026-12-28', done: [] },
      { customerId: 5, phone: '05', lastRepair: '2026-12-28', done: [8, 9] }, // 9 for this repair, 8 three days ago; 7 is longer ago
      { customerId: 9, phone: '09', lastRepair: '2026-12-28', done: [] },
    ]);
  });
  it('a later hour also counts what was approved until then', async () => {
    expect((await ask([YESTERDAY], false, atHour('2026-12-29', 14))).map((v) => v.customerId)).toEqual([1, 4, 5, 8, 9]);
  });
  it('several ranges at once', async () => {
    expect((await ask([YESTERDAY, { from: '2026-06-26', to: '2026-07-02' }])).map((v) => v.customerId)).toEqual([1, 3, 4, 5, 9]);
  });
  it('trial rows and real rows do not see each other', async () => {
    expect((await ask([YESTERDAY], true)).map((v) => [v.customerId, v.done])).toEqual([[4, []], [5, []], [7, []], [9, []]]);
  });
});
