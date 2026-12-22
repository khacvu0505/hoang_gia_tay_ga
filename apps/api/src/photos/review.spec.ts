// Duyệt sổ thu with a small fake database: what counts as revenue, who may touch it, and that every step is logged.
import type { PrismaService } from '../prisma/prisma.service.js';
import { type Drive, DriveError } from './drive.js';
import { type LineInput, parseDate, parseIds, parseLine, ReviewService } from './review.service.js';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function setup() {
  const pages: Row[] = [{ id: 1, branchId: 1, date: new Date('2026-12-20') }, { id: 2, branchId: 2, date: null }];
  const line = (id: number, pageId: number, o: Row = {}): Row => ({ id, pageId, rowNo: id, plate: '10001', phone: '0900000001', bike: 'Vision', work: 'Nhớt', isBill: false, cash: 180_000, transfer: null, status: 'draft', reasons: ['page_date'], customerId: null, vehicleId: null, confirmedAt: null, ...o });
  const lines: Row[] = [line(1, 1), line(2, 1, { plate: '10002', phone: '9000000002' }), line(3, 1, { cash: null }), line(4, 2)];
  const bill = (id: number, branchId: number, lineId: number | null, o: Row = {}): Row => ({ id, branchId, photoId: id, lineId, status: 'draft', reasons: [], customerName: null, ...o });
  const bills: Row[] = [bill(11, 1, null, { customerName: 'Chị A' }), bill(12, 1, 2), bill(13, 2, null)];
  const customers: Row[] = [];
  const vehicles: Row[] = [];
  const logs: Row[] = [];
  let id = 100;
  const add = (t: Row[], r: Row) => (t.push({ id: ++id, ...r }), t.at(-1)!);
  const full = (l: Row) => ({ ...l, page: pages.find((p) => p.id === l.pageId)!, bill: bills.find((b) => b.lineId === l.id) ?? null });
  const inStore = (l: Row, w: Row) => w.page?.branchId === undefined || full(l).page.branchId === w.page.branchId;
  const unused = (key: string) => (r: Row, w: Row) => r.id === w.id && !lines.some((l) => l[key] === r.id);
  const drop = (t: Row[], match: (r: Row, w: Row) => boolean) => async ({ where }: Row) => void t.splice(0, t.length, ...t.filter((r) => !match(r, where)));
  const db: Row = {
    $executeRaw: async () => 0,
    // All or nothing, like the real one.
    $transaction: async (f: (tx: Row) => Promise<unknown>) => {
      const tables = [pages, lines, bills, customers, vehicles, logs];
      const saved = structuredClone(tables);
      try {
        return await f(db);
      } catch (e) {
        tables.forEach((t, i) => t.splice(0, t.length, ...saved[i]));
        throw e;
      }
    },
    ledgerPage: {
      findFirst: async ({ where: w }: Row) => pages.find((p) => p.id === w.id && (w.branchId === undefined || p.branchId === w.branchId)) ?? null,
      findUniqueOrThrow: async ({ where: w }: Row) => ({ ...pages.find((p) => p.id === w.id)!, lines: lines.filter((l) => l.pageId === w.id && l.status === 'confirmed') }),
      update: async ({ where: w, data }: Row) => Object.assign(pages.find((p) => p.id === w.id)!, data),
    },
    ledgerLine: {
      findFirst: async ({ where: w }: Row) => lines.filter((l) => l.id === w.id && inStore(l, w)).map(full)[0] ?? null,
      findUniqueOrThrow: async ({ where: w }: Row) => full(lines.find((l) => l.id === w.id)!),
      findMany: async ({ where: w }: Row) => lines.filter((l) => w.id.in.includes(l.id) && inStore(l, w)).map(full),
      update: async ({ where: w, data }: Row) => Object.assign(lines.find((l) => l.id === w.id)!, data),
    },
    repairBill: {
      findFirst: async ({ where: w }: Row) => bills.find((b) => b.id === w.id && (w.branchId === undefined || b.branchId === w.branchId) && (!w.status || b.status === w.status) && (!w.OR || w.OR.some((o: Row) => o.lineId === b.lineId))) ?? null,
      update: async ({ where: w, data }: Row) => Object.assign(bills.find((b) => b.id === w.id)!, data),
      updateMany: async ({ where: w, data }: Row) => {
        const hit = bills.filter((b) => b.id === w.id && b.lineId === w.lineId && b.status === w.status);
        hit.forEach((b) => Object.assign(b, data));
        return { count: hit.length };
      },
    },
    customer: {
      upsert: async ({ where: w, create }: Row) => customers.find((c) => c.phone === w.phone) ?? add(customers, create),
      update: async ({ where: w, data }: Row) => Object.assign(customers.find((c) => c.id === w.id)!, data),
      deleteMany: drop(customers, unused('customerId')),
    },
    vehicle: {
      upsert: async ({ create: c }: Row) => vehicles.find((v) => v.customerId === c.customerId && v.plate === c.plate) ?? add(vehicles, c),
      update: async ({ where: w, data }: Row) => Object.assign(vehicles.find((v) => v.id === w.id)!, data),
      deleteMany: drop(vehicles, unused('vehicleId')),
    },
    reviewLog: { create: async ({ data }: Row) => add(logs, data), createMany: async ({ data }: Row) => data.forEach((d: Row) => add(logs, d)) },
    photo: { findFirst: async ({ where: w }: Row) => (w.branchId === 2 ? null : { driveId: w.id === 9 ? 'gone' : 'x', mimeType: w.id === 8 ? 'image/svg+xml' : 'image/jpeg' }) },
  };
  const drive = { download: vi.fn(async (d: string): Promise<Buffer | null> => (d === 'gone' ? null : Buffer.from('img'))) };
  return { service: new ReviewService(db as unknown as PrismaService, drive as unknown as Drive), pages, lines, bills, customers, vehicles, logs, drive };
}
const owner = { userId: 7, store: undefined };
const input = (o: Partial<LineInput> = {}): LineInput => ({ plate: '10001', phone: '0900000001', bike: 'Vision', work: 'Nhớt', cash: 180_000, transfer: null, billId: null, ...o });

describe('approving a line', () => {
  it('saves the correction, makes the customer and the bike, joins the hóa đơn, and logs old and new', async () => {
    const t = setup();
    await t.service.confirm(1, input({ phone: '0900000009', billId: 11 }), owner);
    expect(t.lines[0]).toMatchObject({ status: 'confirmed', phone: '0900000009', reasons: [], customerId: t.customers[0].id, vehicleId: t.vehicles[0].id });
    expect(t.customers).toMatchObject([{ phone: '0900000009', name: 'Chị A' }]);
    expect(t.bills[0]).toMatchObject({ lineId: 1, status: 'confirmed' });
    expect(t.logs).toMatchObject([{ billId: 11, action: 'fix', changes: { lineId: [null, 1] } }, { lineId: 1, userId: 7, action: 'confirm', changes: { phone: ['0900000001', '0900000009'], billId: [null, 11], reasons: ['page_date'] } }]);
    expect(Object.keys(t.logs[1].changes as object).sort()).toEqual(['billId', 'phone', 'reasons']);
  });
  it('without a phone the money counts but there is no customer; without a plate there is no bike', async () => {
    const t = setup();
    await t.service.confirm(1, input({ phone: null }), owner);
    await t.service.confirm(2, input({ plate: null }), owner);
    expect(t.lines[0]).toMatchObject({ status: 'confirmed', customerId: null, vehicleId: null });
    expect(t.lines[1]).toMatchObject({ status: 'confirmed', vehicleId: null });
    expect([t.customers.length, t.vehicles.length]).toEqual([1, 0]);
  });
  it('refuses: no money, wrong phone or plate, no day, already settled, a hóa đơn of another line or store', async () => {
    const t = setup();
    const bad = async (id: number, o: Partial<LineInput>, text: string) => expect(t.service.confirm(id, input(o), owner)).rejects.toThrow(text);
    await bad(1, { cash: null }, 'chưa có số tiền');
    await bad(1, { phone: '9000000002' }, 'số điện thoại');
    await bad(1, { plate: '59X1' }, 'biển số');
    await bad(1, { billId: 12 }, 'gắn với dòng khác');
    await bad(1, { billId: 13 }, 'gắn với dòng khác');
    await bad(4, {}, 'chọn ngày');
    await bad(99, {}, 'Không tìm thấy');
    expect([t.logs, t.customers, t.lines.every((l) => l.status === 'draft')]).toEqual([[], [], true]);
    await t.service.confirm(1, input(), owner);
    await bad(1, {}, 'đã được xử lý');
  });
  it('taking the hóa đơn off a line sets it free, with a log so the nightly job does not join it again', async () => {
    const t = setup();
    await t.service.confirm(2, input(), owner);
    expect(t.bills[1]).toMatchObject({ lineId: null, status: 'draft', reasons: ['not_in_ledger'] });
    expect(t.logs[0]).toMatchObject({ billId: 12, userId: 7, action: 'fix', changes: { lineId: [2, null] } });
  });
  it('several at once: all or none', async () => {
    const t = setup();
    await expect(t.service.confirmMany([1, 3], owner)).rejects.toThrow('Dòng 3: chưa có số tiền');
    expect([t.lines[0].status, t.customers, t.logs]).toEqual(['draft', [], []]);
    await expect(t.service.confirmMany([1, 4], owner)).rejects.toThrow('Không tìm thấy');
    expect(await t.service.confirmMany([1], owner)).toEqual({ count: 1 });
    expect(t.lines[0].status).toBe('confirmed');
  });
});

describe('undo and remove', () => {
  it('reopening takes back the customer made by mistake, but not one who has another line', async () => {
    const t = setup();
    await t.service.confirm(1, input({ billId: 11 }), owner);
    await t.service.reopen(1, owner);
    expect(t.lines[0]).toMatchObject({ status: 'draft', customerId: null, vehicleId: null, confirmedAt: null });
    expect([t.customers, t.vehicles, t.bills[0].status]).toEqual([[], [], 'draft']);
    await t.service.confirm(1, input(), owner);
    await t.service.confirm(2, input(), owner);
    await t.service.reopen(1, owner);
    expect([t.customers.length, t.vehicles.length]).toEqual([1, 1]);
    expect(t.logs.filter((l) => l.lineId).map((l) => l.action)).toEqual(['confirm', 'reopen', 'confirm', 'confirm', 'reopen']);
  });
  it('a removed line frees its hóa đơn; a counted line must be reopened first', async () => {
    const t = setup();
    await t.service.remove(2, owner);
    expect([t.lines[1].status, t.bills[1].lineId]).toEqual(['removed', null]);
    await t.service.confirm(1, input(), owner);
    await expect(t.service.remove(1, owner)).rejects.toThrow('đã được xử lý');
  });
  it('a hóa đơn can be removed only while no line has it', async () => {
    const t = setup();
    await t.service.removeBill(11, owner);
    expect(t.bills[0].status).toBe('removed');
    await expect(t.service.removeBill(12, owner)).rejects.toThrow('đã được xử lý');
  });
  it('changing the day is logged on the lines already counted', async () => {
    const t = setup();
    await t.service.confirm(1, input(), owner);
    await t.service.setDate(1, new Date('2026-12-21'), owner);
    await t.service.setDate(1, new Date('2026-12-21'), owner);
    expect(t.pages[0].date).toEqual(new Date('2026-12-21'));
    expect(t.logs.slice(1)).toMatchObject([{ lineId: 1, action: 'fix', changes: { date: ['2026-12-20', '2026-12-21'] } }]);
  });
});

it('a trưởng cửa hàng cannot reach another store in any way', async () => {
  const t = setup();
  const other = { userId: 8, store: 2 };
  const calls = [t.service.confirm(1, input(), other), t.service.confirmMany([1], other), t.service.remove(1, other), t.service.reopen(1, other), t.service.removeBill(11, other), t.service.setDate(1, new Date('2026-12-21'), other), t.service.image(1, 2)];
  for (const c of await Promise.allSettled(calls)) expect(c).toMatchObject({ status: 'rejected', reason: { status: 404 } });
  expect([t.logs, t.lines[0].status, t.drive.download.mock.calls]).toEqual([[], 'draft', []]);
});

it('only real pictures are shown', async () => {
  const t = setup();
  expect((await t.service.image(1)).type).toBe('image/jpeg');
  await expect(t.service.image(8)).rejects.toMatchObject({ status: 404 }); // SVG can carry a script
  await expect(t.service.image(9)).rejects.toThrow('không còn trên Drive');
  t.drive.download.mockRejectedValueOnce(new DriveError('Chưa nối Google Drive.'));
  await expect(t.service.image(1)).rejects.toThrow('Chưa nối');
});

describe('what the page may send', () => {
  it('a line', () => {
    expect(parseLine({ plate: ' 284.13 ', phone: '0900 000 001', bike: '', work: ' Nhớt ', cash: 0, transfer: 5000 })).toEqual({ plate: '28413', phone: '0900000001', bike: null, work: 'Nhớt', cash: null, transfer: 5000, billId: null });
    for (const b of [{ cash: '5' }, { cash: -1 }, { cash: 1.5 }, { cash: 500_000_001 }, { work: 5 }, { work: 'x'.repeat(301) }, { billId: 0 }]) expect(() => parseLine(b)).toThrow();
  });
  it('ids and a day', () => {
    expect(parseIds({ ids: [3, 3, 4] })).toEqual([3, 4]);
    for (const b of [null, {}, { ids: [] }, { ids: ['1'] }]) expect(() => parseIds(b)).toThrow();
    const now = Date.parse('2026-12-23T00:30:00+07:00');
    expect(parseDate({ date: '2026-12-23' }, now).toISOString()).toBe('2026-12-23T00:00:00.000Z');
    for (const date of ['2026-12-24', '2025-12-01', '2026-02-31', null, 5]) expect(() => parseDate({ date }, now)).toThrow();
  });
});
