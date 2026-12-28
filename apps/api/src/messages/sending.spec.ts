// The sending of the day with a table in memory and a fake Zalo. Nothing leaves this machine. The history on fixed rows at the end (read-only).
import 'dotenv/config';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService as Db } from '../prisma/prisma.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Visitor } from './due.js';
import { MessagesService } from './messages.service.js';
import { historyCountsSql, historySql, type SentRow } from './people.sql.js';
import { type Outcome, type Outgoing, Sender, TrialSender } from './sender.js';
import { CHUNK, SendingService } from './sending.service.js';

const at = (s: string) => Date.parse(`2026-12-29T${s}:00+07:00`);
type Sent = { id: number; messageId: number; phone: string; repairDay: Date; trial: boolean; sendDay: Date; state: string; price: number; reason?: string; zaloId?: string | null };

function setup(people: number, send?: (m: Outgoing, n: number) => Outcome) {
  const rows: Sent[] = [];
  const message = { id: 1, group: 'repaired', waitN: 1, waitUnit: 'day', template: 'thanks', sendHour: 9, updatedAt: new Date('2026-12-01'), startDay: new Date('2026-12-01'), endDay: null, liveFrom: new Date('2026-12-01') as Date | null };
  const messages = [message];
  const stops: string[] = [];
  const same = (r: Sent, k: Sent) => r.messageId === k.messageId && r.phone === k.phone && +r.repairDay === +k.repairDay && r.trial === k.trial;
  const visitors = () => Array.from({ length: people }, (_, i): Visitor => ({ customerId: i + 1, phone: `09${String(i).padStart(8, '0')}`, lastRepair: '2026-12-28', done: [] })).filter((v) => !rows.some((r) => r.phone === v.phone));
  const db = {
    customerMessage: { findMany: vi.fn(async () => messages.filter((m) => m.liveFrom)) },
    messageStop: { findMany: async () => stops.map((phone) => ({ phone })) },
    messageSend: {
      createMany: vi.fn(async ({ data: [d] }: { data: Sent[] }) => (rows.some((r) => same(r, d)) ? { count: 0 } : (rows.push({ ...d, id: rows.length + 1 }), { count: 1 }))),
      findUniqueOrThrow: async ({ where }: { where: { messageId_phone_repairDay_trial: Sent } }) => rows.find((r) => same(r, where.messageId_phone_repairDay_trial))!,
      update: vi.fn(async ({ where, data }: { where: { id: number }; data: Partial<Sent> }) => Object.assign(rows[where.id - 1], data)),
    },
    $queryRaw: vi.fn(async () => visitors()),
  };
  const calls: Outgoing[] = [];
  const real = new (class extends Sender {
    readonly trial = false;
    async send(m: Outgoing) {
      calls.push(m);
      return send!(m, calls.length);
    }
  })();
  const sender = send ? real : new TrialSender();
  const problem = vi.fn();
  const make = () => new SendingService(db as unknown as Db, new MessagesService(db as unknown as Db, sender), sender, { problem } as never);
  return { rows, calls, message, messages, stops, db, problem, make, service: make() };
}
const OK = (): Outcome => ({ ok: true, zaloId: 'z1' });

describe('at the hour', () => {
  it('not before, once a day, and not after 12:00', async () => {
    const t = setup(3);
    await t.service.tick(at('08:59'));
    expect(t.rows).toHaveLength(0);
    await t.service.tick(at('09:00'));
    expect(t.rows).toHaveLength(3);
    await t.service.tick(at('09:01'));
    expect(t.db.$queryRaw).toHaveBeenCalledTimes(1);
    const off = setup(3);
    await off.service.tick(at('12:00'));
    expect(off.rows).toHaveLength(0);
    await off.service.tick(at('11:59')); // the server came back late
    expect(off.rows).toHaveLength(3);
  });
  it('a trial writes the row as a trial, with the price it would cost', async () => {
    const t = setup(1);
    await t.service.tick(at('09:00'));
    expect(t.rows[0]).toMatchObject({ messageId: 1, phone: '0900000000', repairDay: new Date('2026-12-28'), sendDay: new Date('2026-12-29'), trial: true, state: 'sent', price: 300 });
  });
  it('nothing runs: nothing is written', async () => {
    const t = setup(3);
    t.message.liveFrom = null;
    await t.service.tick(at('09:00'));
    expect([t.rows.length, t.db.$queryRaw.mock.calls.length]).toEqual([0, 0]);
  });
});

describe('each message at its own hour', () => {
  it('14:00 sends at 14:00; a late server never sends at 22:00', async () => {
    const t = setup(2);
    t.message.sendHour = 14;
    await t.service.tick(at('13:59'));
    expect(t.rows).toHaveLength(0);
    await t.service.tick(at('14:00'));
    expect(t.rows).toHaveLength(2);
    const late = setup(2);
    late.message.sendHour = 20;
    await late.service.tick(at('22:00'));
    expect(late.rows).toHaveLength(0);
    await late.service.tick(at('21:59'));
    expect(late.rows).toHaveLength(2);
  });
  it('two messages for the same people on one day: one each, at the hour of the shorter wait', async () => {
    const t = setup(2);
    t.message.sendHour = 14;
    t.messages.push({ ...t.message, id: 2, waitN: 2, sendHour: 9 });
    t.db.$queryRaw.mockImplementation(async () => [{ customerId: 1, phone: '0900000000', lastRepair: '2026-12-27', done: [] }, { customerId: 2, phone: '0900000001', lastRepair: '2026-12-27', done: [1] }].filter((v) => !t.rows.some((r) => r.phone === v.phone)));
    await t.service.tick(at('09:00'));
    expect(t.rows.map((r) => [r.phone, r.messageId])).toEqual([['0900000001', 2]]); // the first person waits for 14:00
    await t.service.tick(at('14:00'));
    expect(t.rows.map((r) => [r.phone, r.messageId])).toEqual([['0900000001', 2], ['0900000000', 1]]);
  });
  it('moved to an hour that has passed: tomorrow, as the page says', async () => {
    const t = setup(2);
    Object.assign(t.message, { sendHour: 9, updatedAt: new Date(at('10:30')) }); // was 18:00 until now
    await t.service.tick(at('10:31'));
    expect(t.rows).toHaveLength(0);
    await t.make().tick(at('10:32')); // also after a restart
    expect(t.rows).toHaveLength(0);
  });
});

describe('never twice', () => {
  it('two servers at the same minute', async () => {
    const t = setup(30, OK);
    await Promise.all([t.make().tick(at('09:00')), t.make().tick(at('09:00'))]);
    expect(t.calls).toHaveLength(30);
    expect(new Set(t.calls.map((c) => c.phone)).size).toBe(30);
    expect(new Set(t.calls.map((c) => c.trackingId)).size).toBe(30);
  });
  it('the database fails in the middle: the next tick goes on with the rest', async () => {
    const t = setup(5, OK);
    t.db.messageSend.update.mockRejectedValueOnce(new Error('gone'));
    await expect(t.service.tick(at('09:00'))).rejects.toThrow('gone');
    await t.service.tick(at('09:01'));
    expect(t.calls).toHaveLength(5);
    expect(t.rows.map((r) => r.state)).toEqual(['sending', 'sent', 'sent', 'sent', 'sent']); // the first was sent, but nobody could write it down
  });
  it('no answer from Zalo: stays unknown, is not tried again, the others go on', async () => {
    const t = setup(3, (_m, n) => {
      if (n === 2) throw new Error('timeout');
      return OK();
    });
    await t.service.tick(at('09:00'));
    await t.make().tick(at('09:05')); // after a restart
    expect(t.rows.map((r) => r.state)).toEqual(['sent', 'sending', 'sent']);
    expect([t.calls.length, t.problem.mock.calls.length]).toEqual([3, 1]);
  });
});

describe('while it is sending', () => {
  it('a refusal is written with the reason', async () => {
    const t = setup(2, (_m, n) => (n === 1 ? { ok: false, reason: 'Khách không dùng Zalo' } : OK()));
    await t.service.tick(at('09:00'));
    expect(t.rows.map((r) => [r.state, r.reason ?? r.zaloId])).toEqual([['failed', 'Khách không dùng Zalo'], ['sent', 'z1']]);
  });
  it('back to Nháp in the middle: the rest gets nothing', async () => {
    const t = setup(CHUNK * 3, (_m, n) => {
      if (n === 5) t.message.liveFrom = null;
      return OK();
    });
    await t.service.tick(at('09:00'));
    expect(t.calls).toHaveLength(CHUNK);
  });
  it('somebody who asked to stop after the list was made gets nothing', async () => {
    const t = setup(3, OK);
    t.stops.push('0900000001');
    await t.service.tick(at('09:00'));
    expect(t.calls.map((c) => c.phone)).toEqual(['0900000000', '0900000002']);
  });
});

// ---------- the history, with rows in place of the tables ----------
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

describe.skipIf(!prisma)('history (read-only)', () => {
  afterAll(() => prisma?.$disconnect());
  const TABLES: Record<string, string> = {
    'core.message_send': `(SELECT * FROM (VALUES
      (1, 1, '0900000101', '2026-12-28'::date, false, 'delivered', NULL, now()), (2, 1, '0900000102', '2026-12-28', false, 'sent', NULL, now()), (3, 1, '0900000103', '2026-12-29', false, 'failed', 'Không có Zalo', now()),
      (4, 1, '0900000104', '2026-12-29', false, 'sending', NULL, now()), (5, 1, '0900000105', '2026-12-29', false, 'sending', NULL, now() - interval '1 hour'), (6, 1, '0900000106', '2026-12-29', false, 'left_out', NULL, now()),
      (7, 1, '0900000107', '2026-12-29', true, 'sent', NULL, now())) t(id, message_id, phone, send_day, trial, state, reason, updated_at))`,
    'core.customer_message': `(SELECT 1 AS id, 'thanks' AS template)`,
    'core.customer': `(SELECT * FROM (VALUES (11, '0900000101', 'Chị Đức'), (12, '0900000102', 'Anh An')) t(id, phone, name))`,
  };
  const onRows = (q: Prisma.Sql) => new Prisma.Sql(q.strings.map((s) => s.replace(/core\.(message_send|customer_message|customer)\b/g, (t) => TABLES[t])), q.values);
  const ids = async (q: string, show: 'all' | 'arrived' | 'waiting' | 'failed') => (await prisma!.$queryRaw<SentRow[]>(onRows(historySql({ q, show, page: 1 }, false)))).map((r) => r.id);

  it('newest first, without people taken off the list and without trials; each filter', async () => {
    expect(await ids('', 'all')).toEqual([5, 4, 3, 2, 1]);
    expect([await ids('', 'arrived'), await ids('', 'waiting'), await ids('', 'failed')]).toEqual([[1], [4, 2], [5, 3]]);
    expect(await prisma!.$queryRaw(onRows(historyCountsSql('', false)))).toEqual([{ all: 5, arrived: 1, waiting: 2, failed: 2 }]);
    expect(await prisma!.$queryRaw(onRows(historyCountsSql('', true)))).toEqual([{ all: 1, arrived: 0, waiting: 1, failed: 0 }]);
  });
  it('by name without accents, by part of a number; a customer who is gone still has the row', async () => {
    expect([await ids('duc', 'all'), await ids('102', 'all'), await ids('103', 'all')]).toEqual([[1], [2], [3]]);
    const [first] = await prisma!.$queryRaw<SentRow[]>(onRows(historySql({ q: '105', show: 'all', page: 1 }, false)));
    expect(first).toMatchObject({ id: 5, day: '2026-12-29', dayTotal: 1, customerId: null, name: null, template: 'thanks', state: 'unknown' });
  });
});
