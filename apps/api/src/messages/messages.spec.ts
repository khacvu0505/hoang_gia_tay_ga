// Marketing: what may be sent in, running and stopping with a fake database, and every query once on the local DB (read-only).
import 'dotenv/config';
import type { PrismaService as Db } from '../prisma/prisma.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { parseCustomerId, parseHistory, parseMessage, parseSend } from './input.js';
import { MessagesService, nextDay } from './messages.service.js';
import { hidePhone } from './people.sql.js';
import { TrialSender } from './sender.js';

const at = (s: string) => Date.parse(`${s}:00+07:00`);
const NOW = at('2026-12-28T14:00');
const date = (s: string) => new Date(`${s}T00:00:00Z`);
const body = { group: 'service', waitN: 3, waitUnit: 'month', template: 'service', hour: 9, startDay: '2026-12-29', endDay: null };

describe('what the page may send', () => {
  it('a message; numbers may come as text from the address', () => {
    const ok = { group: 'service', wait: { n: 3, unit: 'month' }, template: 'service', hour: 9, startDay: '2026-12-29', endDay: null };
    expect(parseMessage(body)).toEqual(ok);
    expect([8, 20].map((hour) => parseMessage({ ...body, hour }).hour)).toEqual([8, 20]);
    expect(parseMessage({ ...body, waitN: '3', hour: '9', endDay: '' })).toEqual(ok);
    expect(parseMessage({ ...body, endDay: '2026-12-29' }).endDay).toBe('2026-12-29');
  });
  it.each([
    ['nothing', null], ['an unknown group', { ...body, group: 'never' }], ['a word every object has', { ...body, group: 'constructor' }], ['a wait of another group', { ...body, waitN: 1, waitUnit: 'day' }], ['a template of another group', { ...body, template: 'thanks' }],
    ['no hour', { ...body, hour: undefined }], ['an hour outside the list', { ...body, hour: 21 }], ['half an hour', { ...body, hour: 9.5 }],
    ['no start', { ...body, startDay: '' }], ['a day that does not exist', { ...body, startDay: '2027-02-30' }], ['end before start', { ...body, endDay: '2026-12-28' }], ['end is no day', { ...body, endDay: 5 }],
  ])('not %s', (_n, b) => expect(() => parseMessage(b)).toThrow());
  it('the small ones', () => {
    expect([parseSend({ send: false }), parseCustomerId({ customerId: 4 })]).toEqual([false, 4]);
    for (const b of [null, { send: 'no' }]) expect(() => parseSend(b)).toThrow();
    for (const b of [null, { customerId: '4' }, { customerId: 0 }]) expect(() => parseCustomerId(b)).toThrow();
    expect(parseHistory(undefined, undefined, undefined)).toEqual({ q: '', show: 'all', page: 1 });
    expect(parseHistory('an', 'failed', '2')).toEqual({ q: 'an', show: 'failed', page: 2 });
    expect(() => parseHistory('', 'x', '1')).toThrow();
    expect(() => parseHistory('', 'all', '0')).toThrow();
    expect(hidePhone('0900000102')).toBe('09•• ••• 102');
  });
  it('the next sending is today until the hour comes', () => {
    expect([nextDay(at('2026-12-28T08:59'), 9), nextDay(at('2026-12-28T09:00'), 9), nextDay(at('2026-12-28T09:00'), 14), nextDay(at('2026-12-31T23:00'), 20)]).toEqual(['2026-12-28', '2026-12-29', '2026-12-28', '2027-01-01']);
  });
});

type Row = Record<string, unknown>;
const row = (over: Row = {}): Row => ({ id: 1, group: 'service', waitN: 3, waitUnit: 'month', template: 'service', sendHour: 9, updatedAt: date('2026-12-01'), startDay: date('2026-12-01'), endDay: null, liveFrom: null, liveBy: null, ...over });
function setup(m: Row | null, o: { sends?: number; visitors?: Row[]; changed?: number } = {}) {
  const customerMessage = { findUnique: vi.fn(async () => m), findMany: vi.fn(async () => (m?.liveFrom ? [m] : [])), updateMany: vi.fn<(q: { where: Row; data: Row }) => Promise<unknown>>(async () => ({ count: o.changed ?? 1 })), create: vi.fn<(q: { data: Row }) => Promise<unknown>>(async () => ({ id: 8 })) };
  const messageSend = { groupBy: vi.fn<() => Promise<Row[]>>(async () => []), count: vi.fn(async () => o.sends ?? 0), createMany: vi.fn<(q: { data: Row[] }) => Promise<unknown>>(async () => ({ count: 1 })), deleteMany: vi.fn<(q: { where: Row }) => Promise<unknown>>(async () => ({ count: 1 })) };
  const messageStop = { createMany: vi.fn<(q: unknown) => Promise<unknown>>(async () => ({})), deleteMany: vi.fn<(q: unknown) => Promise<unknown>>(async () => ({})) };
  const customer = { findUnique: vi.fn(async () => ({ phone: '0900000007' })) };
  const service = new MessagesService({ customerMessage, messageSend, messageStop, customer, $queryRaw: vi.fn(async () => o.visitors ?? []) } as unknown as Db, new TrialSender());
  return { service, customerMessage, messageSend, messageStop };
}
const saved = (t: ReturnType<typeof setup>) => t.customerMessage.updateMany.mock.calls[0][0];

describe('setting up', () => {
  it('a new message is a Nháp', async () => {
    const t = setup(null);
    expect(await t.service.create(parseMessage(body))).toEqual({ id: 8 });
    expect(t.customerMessage.create.mock.calls[0][0].data).toEqual({ group: 'service', waitN: 3, waitUnit: 'month', template: 'service', sendHour: 9, startDay: date('2026-12-29'), endDay: null });
  });
  it('runs from tomorrow when the start day has passed, from the start day when it is later', async () => {
    const t = setup(row());
    expect(await t.service.run(1, 'Lan', NOW)).toEqual({ id: 1, liveFrom: '2026-12-29' });
    expect(saved(t)).toEqual({ where: { id: 1, liveFrom: null }, data: { liveFrom: date('2026-12-29'), liveBy: 'Lan' } });
    expect(await setup(row({ startDay: date('2027-01-05') })).service.run(1, 'Lan', NOW)).toMatchObject({ liveFrom: '2027-01-05' });
  });
  it('does not run when the end is over; pressing twice changes nothing', async () => {
    await expect(setup(row({ endDay: date('2026-12-28') })).service.run(1, 'Lan', NOW)).rejects.toMatchObject({ status: 400 });
    const t = setup(row({ liveFrom: date('2026-12-10') }));
    expect(await t.service.run(1, 'Lan', NOW)).toEqual({ id: 1, liveFrom: '2026-12-10' });
    expect(t.customerMessage.updateMany).not.toHaveBeenCalled();
    await expect(setup(null).service.run(1, 'Lan', NOW)).rejects.toMatchObject({ status: 404 });
  });
  it('started: the start day stays, the end day can change; not started: the first sending moves along', async () => {
    const started = setup(row({ liveFrom: date('2026-12-10') }));
    await started.service.update(1, parseMessage({ ...body, startDay: '2027-03-01', endDay: '2027-03-31' }), NOW);
    expect(saved(started).data).toMatchObject({ startDay: date('2026-12-01'), endDay: date('2027-03-31'), liveFrom: date('2026-12-10') });
    const soon = setup(row({ startDay: date('2027-01-05'), liveFrom: date('2027-01-05') }));
    await soon.service.update(1, parseMessage({ ...body, startDay: '2027-02-01' }), NOW);
    expect(saved(soon).data).toMatchObject({ startDay: date('2027-02-01'), liveFrom: date('2027-02-01') });
    const draft = setup(row());
    await draft.service.update(1, parseMessage(body), NOW);
    expect(saved(draft).data).toMatchObject({ liveFrom: null });
  });
  it('a group that got messages stays; two people at once: the second is told', async () => {
    const other = parseMessage({ ...body, group: 'away', waitN: 6, template: 'voucher' });
    await expect(setup(row(), { sends: 3 }).service.update(1, other, NOW)).rejects.toMatchObject({ status: 409 });
    await expect(setup(row(), { changed: 0 }).service.update(1, parseMessage(body), NOW)).rejects.toMatchObject({ status: 409 });
  });
});

describe('the next sending', () => {
  const visitor = { customerId: 7, phone: '0900000007', lastRepair: '2026-09-29', done: [] };
  it('how many on the first day, and what it costs; later than tomorrow is not known', async () => {
    const t = setup(null, { visitors: [visitor, { ...visitor, customerId: 8, lastRepair: '2026-09-28' }] });
    expect(await t.service.first(parseMessage(body), null, NOW)).toEqual({ liveFrom: '2026-12-29', people: 1, cost: 300 });
    expect(await t.service.first(parseMessage({ ...body, startDay: '2027-01-05' }), null, NOW)).toEqual({ liveFrom: '2027-01-05', people: null, cost: null });
  });
  it('an hour still to come sends today, 9:00 has its turn tomorrow; who gets one today can get the other tomorrow', async () => {
    const page = async (...over: Row[]) => {
      const t = setup(null, { visitors: [{ ...visitor, lastRepair: '2026-09-28', day: '2026-09-28', people: 1 }] });
      t.customerMessage.findMany.mockResolvedValue(over.map((o, i) => row({ id: i + 1, liveFrom: date('2026-12-10'), ...o })));
      return (await t.service.overview(NOW)).messages.map((m) => [m.id, m.hour, m.nextOn, m.next]);
    };
    expect(await page({ sendHour: 18 }, {})).toEqual([[1, 18, '2026-12-28', 1], [2, 9, '2026-12-29', 1]]);
    expect(await page({ sendHour: 18 }, { sendHour: 20 })).toEqual([[1, 18, '2026-12-28', 1], [2, 20, '2026-12-28', 0]]); // one a day
  });
  it('taking somebody off, and putting them back', async () => {
    const t = setup(row({ liveFrom: date('2026-12-10') }), { visitors: [visitor] });
    const where = { messageId: 1, phone: '0900000007', sendDay: date('2026-12-29'), trial: true, state: 'left_out' };
    await t.service.choose(1, 7, false, NOW);
    expect(t.messageSend.createMany.mock.calls[0][0].data).toEqual([{ ...where, repairDay: date('2026-09-29') }]);
    await t.service.choose(1, 7, true, NOW);
    expect(t.messageSend.deleteMany.mock.calls[0][0]).toEqual({ where }); // never a row that was really sent
    await expect(setup(row({ liveFrom: date('2026-12-10') })).service.choose(1, 7, false, NOW)).rejects.toMatchObject({ status: 409 });
  });
  it('asking to stop is kept by phone', async () => {
    const t = setup(null);
    await t.service.setStop(7, true, 'Lan');
    expect(t.messageStop.createMany).toHaveBeenCalledWith({ data: [{ phone: '0900000007', who: 'Lan' }], skipDuplicates: true });
  });
});

// ---------- the real queries, read-only ----------
let prisma: PrismaService | undefined;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.searchParams.set('options', '-c default_transaction_read_only=on');
  process.env.DATABASE_URL = url.toString();
  prisma = new PrismaService();
  const [t] = await prisma.$queryRaw<{ ro: string; ready: boolean }[]>`SELECT current_setting('default_transaction_read_only') AS ro, to_regclass('core.message_send') IS NOT NULL AS ready`;
  if (t.ro !== 'on' || !t.ready) prisma = undefined;
} catch {
  prisma = undefined;
}

describe.skipIf(!prisma)('on the local database (read-only)', () => {
  afterAll(() => prisma?.$disconnect());
  const real = () => {
    const rows = [row({ id: 1, group: 'repaired', waitN: 1, waitUnit: 'day', template: 'thanks', liveFrom: date('2026-12-01') }), row({ id: 2, liveFrom: date('2026-12-01'), sendHour: 18 }), row({ id: 3, group: 'away', waitN: 6, template: 'voucher' })];
    return new MessagesService({ customerMessage: { findMany: async (q: Row) => (q.where ? rows.slice(0, 2) : rows) }, messageSend: prisma!.messageSend, messageStop: prisma!.messageStop, customer: prisma!.customer, $queryRaw: prisma!.$queryRaw.bind(prisma) } as unknown as Db, new TrialSender());
  };
  it('the numbers of the page and the list say the same', async () => {
    const now = at('2026-12-22T14:00');
    const [page, next] = await Promise.all([real().overview(now), real().next(now)]);
    expect(page).toMatchObject({ trial: true, hours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20] });
    expect(page.messages.map((m) => m.nextOn)).toEqual(['2026-12-23', '2026-12-22', '2026-12-23']);
    expect(page.messages.map((m) => [m.id, m.state, m.started])).toEqual([[1, 'running', true], [2, 'running', true], [3, 'draft', false]]);
    expect(page.messages[2].next).toBe(0);
    for (const m of page.messages) expect(next.people.filter((p) => p.messageId === m.id)).toHaveLength(m.next);
    expect(new Set(next.people.map((p) => p.customerId)).size).toBe(next.people.length);
    for (const p of next.people) expect(p.phone).toMatch(/^0\d•• ••• \d{3}$/);
    if (process.env.SHOW) console.log(page.messages.map((m) => [m.group, m.people, m.next]), next.people.slice(0, 2));
  });
  it('history: every filter, by name and by number', async () => {
    for (const show of ['all', 'arrived', 'waiting', 'failed']) for (const q of ['', 'đức', '102', '%']) expect(await real().history(parseHistory(q, show, '1'))).toMatchObject({ trial: true, rows: expect.any(Array), counts: { all: expect.any(Number), failed: expect.any(Number) } });
    expect(Array.isArray(await real().stops())).toBe(true);
  });
});
