// Khách hàng: one customer per phone, nothing with a history is lost, and the list query on fixed rows (read-only, needs the local DB).
import 'dotenv/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CustomersService, parseBike, parseCustomer, parseName, parsePage, parsePlate } from './customers.service.js';
import { customerListSql, type CustomerRow, needles, type Sources } from './customers.sql.js';

const duplicate = () => new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' });

describe('what the page may send', () => {
  it('a customer', () => {
    expect(parseCustomer({ phone: '0900 000.001', name: ' Anh B ', plate: '284.13', bike: 'Vision' })).toEqual({ phone: '0900000001', name: 'Anh B', vehicle: { plate: '28413', bike: 'Vision' } });
    expect(parseCustomer({ phone: '0900000001', name: '', plate: '' })).toEqual({ phone: '0900000001', name: null, vehicle: null });
    for (const b of [null, {}, { phone: '900000001' }, { phone: '0100000001' }, { phone: 900000001 }, { phone: '0900000001', plate: '59X1' }, { phone: '0900000001', bike: 'Vision' }, { phone: '0900000001', name: 'x'.repeat(101) }]) expect(() => parseCustomer(b)).toThrow();
  });
  it('a bike, a name, a page number', () => {
    expect(parseBike({ plate: '2841' })).toEqual({ plate: '2841', bike: null });
    expect(() => parseBike({})).toThrow('Biển số');
    expect(parsePlate('02194')).toBe('02194');
    for (const p of ['219', '59X1', '%']) expect(() => parsePlate(p)).toThrow('Biển số');
    expect([parseName({ name: ' A ' }), parseName({ name: ' ' }), parseName(null)]).toEqual(['A', null, null]);
    expect([parsePage(undefined), parsePage('3')]).toEqual([1, 3]);
    for (const p of ['0', '-1', '1.5', 'x', ['1', '2']]) expect(() => parsePage(p)).toThrow();
  });
  it('the search text', () => {
    expect(needles('  ')).toBeNull();
    expect(needles(' Nguyễn   Đức ')).toEqual({ name: 'nguyen duc', digits: '' });
    expect(needles('0900 000.1')).toMatchObject({ digits: '09000001' });
    expect(needles('Anh 2')).toEqual({ name: 'anh 2', digits: '' });
  });
});

describe('saving', () => {
  const setup = (o: Record<string, unknown> = {}) => {
    const customer = { findUnique: vi.fn(async (): Promise<unknown> => null), create: vi.fn(async (): Promise<unknown> => ({ id: 5 })), updateMany: vi.fn(async () => ({ count: 1 })), deleteMany: vi.fn(async () => ({ count: 1 })), ...o };
    const vehicle = { create: vi.fn(async (): Promise<unknown> => ({})), findMany: vi.fn(async (): Promise<unknown[]> => []) };
    const ledgerLine = { findMany: vi.fn(async (): Promise<unknown[]> => []) };
    const db = { customer, vehicle, ledgerLine, $transaction: async (f: (tx: unknown) => unknown) => f({ customer, vehicle }) };
    return { service: new CustomersService(db as unknown as PrismaService), customer, vehicle, ledgerLine };
  };
  const input = { phone: '0900000001', name: 'Anh B', vehicle: { plate: '28413', bike: null } };

  it('a new customer and bike are marked as entered by a person', async () => {
    const t = setup();
    expect(await t.service.create(input)).toEqual({ id: 5, existed: false });
    expect(t.customer.create).toHaveBeenCalledWith({ data: { phone: '0900000001', name: 'Anh B', byHand: true, vehicles: { create: { plate: '28413', bike: null, byHand: true } } }, select: { id: true } });
  });
  it('a known phone gives that customer back and changes nothing, also when both arrive at once', async () => {
    const t = setup({ findUnique: vi.fn(async () => ({ id: 9 })) });
    expect(await t.service.create(input)).toEqual({ id: 9, existed: true });
    expect(t.customer.create).not.toHaveBeenCalled();
    const race = setup({ findUnique: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ id: 9 }), create: vi.fn().mockRejectedValue(duplicate()) });
    expect(await race.service.create(input)).toEqual({ id: 9, existed: true });
  });
  it('a name or a bike added by a person marks the customer; a bike twice is refused', async () => {
    const t = setup();
    await t.service.rename(5, 'Chị C');
    await t.service.addBike(5, { plate: '1234', bike: 'Lead' });
    expect(t.customer.updateMany.mock.calls).toEqual([[{ where: { id: 5 }, data: { name: 'Chị C', byHand: true } }], [{ where: { id: 5 }, data: { byHand: true } }]]);
    t.vehicle.create.mockRejectedValueOnce(duplicate());
    await expect(t.service.addBike(5, { plate: '1234', bike: null })).rejects.toThrow('đã có xe biển số 1234');
  });
  it('says which other customers have a bike with the same plate digits', async () => {
    const t = setup({ findUnique: vi.fn(async () => ({ id: 5, phone: '0900000001', name: null, vehicles: [{ id: 1, plate: '28413', bike: 'AB' }, { id: 2, plate: '7083', bike: null }], lines: [] })) });
    t.vehicle.findMany.mockResolvedValueOnce([{ plate: '28413', bike: 'Vision', customer: { id: 9, phone: '0911222333', name: 'Chị C' } }]);
    t.ledgerLine.findMany.mockResolvedValueOnce([{ plate: '7083' }]); // approved without a phone
    expect((await t.service.one(5)).vehicles).toEqual([{ id: 1, plate: '28413', bike: 'AB', alsoAt: [{ id: 9, phone: '0911222333', name: 'Chị C', bike: 'Vision' }] }, { id: 2, plate: '7083', bike: null, alsoAt: [{ id: null, phone: null, name: null, bike: null }] }]);
    expect(t.vehicle.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { plate: { in: ['28413', '7083'] }, customerId: { not: 5 } } }));
  });
  it('visits without a phone, by plate: every bike type on them, and the customers with that plate', async () => {
    const t = setup();
    const line = (id: number, bike: string | null, cash: number) => ({ id, plate: '30940', bike, work: null, cash, transfer: null, bill: null, page: { date: new Date('2026-12-21'), photoId: 7, branch: { code: 'CN01', name: 'A' } } });
    t.ledgerLine.findMany.mockResolvedValueOnce([line(2, 'Honda150', 200), line(1, 'SH', 50), line(3, null, 1)]);
    t.vehicle.findMany.mockResolvedValueOnce([{ plate: '30940', bike: 'SH', customer: { id: 9, phone: '0911222333', name: null } }]);
    expect(await t.service.byPlate('30940')).toMatchObject({ id: null, phone: null, name: null, paid: 251, vehicles: [{ plate: '30940', bike: 'Honda150, SH', alsoAt: [{ id: 9, phone: '0911222333', name: null, bike: 'SH' }] }], visits: [{ id: 2, date: '2026-12-21' }, { id: 1 }, { id: 3 }] });
    expect(t.ledgerLine.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'confirmed', customerId: null, plate: '30940' } }));
    await expect(t.service.byPlate('30940')).rejects.toMatchObject({ status: 404 });
  });
  it('only a customer without any line can be deleted; an unknown one is 404', async () => {
    const t = setup();
    expect(await t.service.remove(5)).toEqual({ id: 5 });
    expect(t.customer.deleteMany).toHaveBeenCalledWith({ where: { id: 5, lines: { none: {} } } });
    const none = { deleteMany: vi.fn(async () => ({ count: 0 })), updateMany: vi.fn(async () => ({ count: 0 })) };
    await expect(setup({ ...none, findUnique: vi.fn(async () => ({ id: 5 })) }).service.remove(5)).rejects.toThrow('đã có lịch sử');
    const gone = setup(none).service;
    for (const c of await Promise.allSettled([gone.remove(5), gone.one(5), gone.rename(5, null), gone.addBike(5, { plate: '1234', bike: null })])) expect(c).toMatchObject({ status: 'rejected', reason: { status: 404 } });
  });
});

// ---------- the list, on fixed rows: nothing is read from or written to the tables ----------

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

describe.skipIf(!prisma)('the list (read-only)', () => {
  afterAll(() => prisma?.$disconnect());
  const src: Sources = {
    customer: Prisma.sql`(VALUES (1, '0900000001', 'Nguyễn Văn Đức', '2026-12-01'::timestamptz), (2, '0911222333', NULL, '2026-12-01'::timestamptz), (3, '0988000111', 'Chị Hoa', '2026-12-22T18:00:00Z'::timestamptz)) AS`,
    vehicle: Prisma.sql`(VALUES (1, 1, '28413', NULL), (2, 1, '7083', 'Vision'), (3, 2, '10002', 'AB')) AS`,
    line: Prisma.sql`(VALUES (1, 1, 1, 'confirmed', 180000, NULL::int, '28413', NULL), (2, 1, 2, 'confirmed', NULL, 500000, '7083', NULL), (3, 1, 2, 'draft', 999000, NULL, NULL, NULL), (4, 2, 2, 'confirmed', 100000, 20000, '10002', NULL)) AS`,
    page: Prisma.sql`(VALUES (1, '2026-12-10'::date), (2, '2026-12-20'::date)) AS`,
  };
  // A VALUES list needs its column names after the alias, so the aliases of the real query are wrapped here.
  const cols = { customer: 'id, phone, name, created_at', vehicle: 'id, customer_id, plate, bike', line: 'id, customer_id, page_id, status, cash, transfer, plate, bike', page: 'id, date' };
  const rows = Object.fromEntries(Object.entries(src).map(([k, v]) => [k, Prisma.sql`(SELECT * FROM ${v} x(${Prisma.raw(cols[k as keyof Sources])}))`])) as Sources;
  const find = (q: string, page = 1) => prisma!.$queryRaw<CustomerRow[]>(customerListSql(q, page, rows));
  const ids = async (q: string) => (await find(q)).map((c) => c.id);

  it('counts confirmed lines only; newest first, one added by hand from the day it was added (Vietnam time)', async () => {
    const list = await find('');
    expect(list.map((c) => c.id)).toEqual([3, 2, 1]);
    expect(list[0]).toEqual({ id: 3, phone: '0988000111', name: 'Chị Hoa', plates: [], bikes: [], visits: 0, paid: 0, lastVisit: null, total: 3 });
    expect(list[2]).toEqual({ id: 1, phone: '0900000001', name: 'Nguyễn Văn Đức', plates: ['28413', '7083'], bikes: [null, 'Vision'], visits: 2, paid: 680_000, lastVisit: '2026-12-20', total: 3 });
  });
  it('finds by part of a phone, a plate, or a name without accents', async () => {
    expect(await ids('0911 222')).toEqual([2]);
    expect(await ids('7083')).toEqual([1]);
    expect(await ids('duc')).toEqual([1]);
    expect(await ids('ĐỨC')).toEqual([1]);
    expect(await ids('chi hoa')).toEqual([3]);
    expect(await ids('%')).toEqual([]);
  });
  it('approved lines without a phone: one row per plate, never joined to a customer with that plate', async () => {
    const more = {
      ...rows,
      // 5, 6: one plate, two days · 7: same plate as customer 1 · 8: draft · 9: removed · 10: no plate
      line: Prisma.sql`(SELECT * FROM ${rows.line} a UNION ALL SELECT * FROM (VALUES (5, NULL::int, 1, 'confirmed', 200000, 750000, '30940', 'Honda150'), (6, NULL, 2, 'confirmed', 50000, NULL, '30940', 'SH'), (7, NULL, 1, 'confirmed', 10000, NULL, '28413', NULL), (8, NULL, 2, 'draft', 1, NULL, '55555', NULL), (9, NULL, 2, 'removed', 1, NULL, '55555', NULL), (10, NULL, 2, 'confirmed', 1, NULL, NULL, NULL)) b)`,
    };
    const ask = async (q: string, page = 1) => prisma!.$queryRaw<CustomerRow[]>(customerListSql(q, page, more));
    const list = await ask('');
    expect(list.map((c) => c.id ?? c.plates[0])).toEqual([3, 2, 1, '30940', '28413']);
    expect(list[3]).toEqual({ id: null, phone: null, name: null, plates: ['30940'], bikes: ['Honda150, SH'], visits: 2, paid: 1_000_000, lastVisit: '2026-12-20', total: 5 });
    expect((await ask('284.13')).map((c) => c.id)).toEqual([1, null]);
    expect((await ask('hoa')).map((c) => c.id)).toEqual([3]);
    expect(await ask('55555')).toEqual([]);
  });
  it('a page past the end is empty, and the real tables answer too', async () => {
    expect(await find('', 2)).toEqual([]);
    expect(Array.isArray(await prisma!.$queryRaw(customerListSql('a1', 1)))).toBe(true);
  });
});
