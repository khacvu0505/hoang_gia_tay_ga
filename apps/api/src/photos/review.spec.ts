// Duyệt sổ thu with a small fake database: what counts as revenue, who may touch it, and that every step is logged.
import type { PrismaService } from '../prisma/prisma.service.js';
import { type Drive, DriveError } from './drive.js';
import type { LedgerService } from './ledger.service.js';
import { corrected, type LineInput, parseBill, parseDate, parseIds, parseLine, parseRowNo, ReviewService } from './review.service.js';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function setup() {
  const pages: Row[] = [{ id: 1, branchId: 1, date: new Date('2026-12-20') }, { id: 2, branchId: 2, date: null }];
  const line = (id: number, pageId: number, o: Row = {}): Row => ({ id, pageId, rowNo: id, plate: '10001', phone: '0900000001', bike: 'Vision', work: 'Nhớt', isBill: false, cash: 180_000, transfer: null, status: 'draft', reasons: ['page_date'], customerId: null, vehicleId: null, confirmedAt: null, ...o });
  const lines: Row[] = [line(1, 1), line(2, 1, { plate: '10002', phone: '9000000002' }), line(3, 1, { cash: null }), line(4, 2)];
  const bill = (id: number, branchId: number, lineId: number | null, o: Row = {}): Row => ({ id, branchId, photoId: id, lineId, status: 'draft', reasons: [], customerName: null, notes: null, date: null, plate: '10002', writtenTotal: null, items: [{ no: 1, work: null, amount: 300_000 }, { no: 2, work: 'Nhớt', amount: 100_000 }], ...o });
  const bills: Row[] = [bill(11, 1, null, { customerName: 'Chị A' }), bill(12, 1, 2), bill(13, 2, null)];
  const customers: Row[] = [];
  const vehicles: Row[] = [];
  const logs: Row[] = [];
  /** What the software filled in by itself. */
  const autos: Row[] = [];
  let id = 100;
  const add = (t: Row[], r: Row) => (t.push({ id: ++id, ...r }), t.at(-1)!);
  const full = (l: Row) => ({ ...l, page: pages.find((p) => p.id === l.pageId)!, bill: bills.filter((b) => b.lineId === l.id).map((b) => ({ ...b, reviews: autos.filter((a) => a.billId === b.id) }))[0] ?? null });
  const inStore = (l: Row, w: Row) => w.page?.branchId === undefined || full(l).page.branchId === w.page.branchId;
  const unused = (key: string) => (r: Row, w: Row) => r.id === w.id && (r.byHand ?? false) === w.byHand && !lines.some((l) => l[key] === r.id);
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
      findUniqueOrThrow: async ({ where: w }: Row) => ({ ...pages.find((p) => p.id === w.id)!, lines: lines.filter((l) => l.pageId === w.id && l.status !== 'removed').map(full) }),
      update: async ({ where: w, data }: Row) => Object.assign(pages.find((p) => p.id === w.id)!, data),
    },
    ledgerLine: {
      findFirst: async ({ where: w }: Row) => lines.filter((l) => l.id === w.id && inStore(l, w) && l.pageId !== w.pageId?.not && l.status !== w.status?.not && (!w.page?.date || +full(l).page.date === +w.page.date)).map(full)[0] ?? null,
      findUniqueOrThrow: async ({ where: w }: Row) => full(lines.find((l) => l.id === w.id)!),
      findMany: async ({ where: w }: Row) => lines.filter((l) => w.id.in.includes(l.id) && inStore(l, w)).map(full),
      update: async ({ where: w, data }: Row) => Object.assign(lines.find((l) => l.id === w.id)!, data),
      count: async ({ where: w }: Row) => lines.filter((l) => l.pageId === w.pageId && l.status === w.status).length,
    },
    repairBillItem: { update: async ({ where: { billId_no: k }, data }: Row) => Object.assign(bills.find((b) => b.id === k.billId)!.items.find((i: Row) => i.no === k.no)!, data) },
    repairBill: {
      findUniqueOrThrow: async ({ where: w }: Row) => structuredClone({ ...bills.find((b) => b.id === w.id)!, line: lines.filter((l) => l.id === bills.find((b) => b.id === w.id)!.lineId).map((l) => ({ ...l, page: full(l).page }))[0] ?? null }),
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
    reviewLog: { create: async ({ data }: Row) => add(data.action === 'auto' ? autos : logs, data), createMany: async ({ data }: Row) => data.forEach((d: Row) => add(logs, d)) },
    photoFile: { findUnique: async () => null },
    photo: { findFirst: async ({ where: w }: Row) => (w.branchId === 2 ? null : { id: w.id, driveId: w.id === 9 ? 'gone' : 'x', mimeType: w.id === 8 ? 'image/svg+xml' : 'image/jpeg' }) },
  };
  const photos: Row[] = [{ id: 21, branchId: 1, skipped: false, kind: null }, { id: 22, branchId: 1, skipped: false, kind: 'hoa_don', bill: { id: 11 } }, { id: 23, branchId: 1, skipped: true, kind: null }];
  const typing = {
    photo: {
      findFirst: async ({ where: w }: Row) => photos.find((p) => p.id === w.id && !p.skipped && (w.branchId === undefined || p.branchId === w.branchId)) ?? null,
      findUniqueOrThrow: async ({ where: w }: Row) => ({ bill: null, ...photos.find((p) => p.id === w.id)!, page: pages.find((p) => p.photoId === w.id) ?? null }),
      update: async ({ where: w, data }: Row) => Object.assign(photos.find((p) => p.id === w.id)!, data),
    },
    ledgerPage: {
      ...db.ledgerPage,
      create: async ({ data }: Row) => add(pages, { date: null, ...data }),
      findUnique: async ({ where: w }: Row) => pages.filter((p) => p.id === w.id).map((p) => ({ ...p, lines: lines.filter((l) => l.pageId === p.id) }))[0] ?? null,
      deleteMany: async ({ where: w }: Row) => {
        const at = pages.findIndex((p) => p.id === w.id && p.byHand === w.byHand && !lines.some((l) => l.pageId === p.id));
        return { count: at < 0 ? 0 : pages.splice(at, 1).length };
      },
    },
    ledgerLine: { ...db.ledgerLine, create: async ({ data }: Row) => ({ ...add(lines, { status: 'draft', plate: null, phone: null, bike: null, work: null, cash: null, transfer: null, ...data }) }) },
  };
  const drive = { download: vi.fn(async (d: string): Promise<Buffer | null> => (d === 'gone' ? null : Buffer.from('img'))) };
  const ledger = { process: vi.fn(async () => {}) };
  return { service: new ReviewService(db as unknown as PrismaService, drive as unknown as Drive, ledger as unknown as LedgerService), ledger, pages, lines, bills, customers, vehicles, logs, autos, drive, photos, typing: () => Object.assign(db, typing) };
}
const owner = { userId: 7 };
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

describe('typing a page by hand', () => {
  const start = async () => {
    const t = setup();
    t.typing();
    return { ...t, id: (await t.service.typePage(21)).id };
  };
  it('opens one page for the photo, however often it is asked for', async () => {
    const t = await start();
    expect(t.pages.at(-1)).toMatchObject({ id: t.id, branchId: 1, photoId: 21, byHand: true, date: null });
    expect(t.photos[0].kind).toBe('so_thu');
    expect(await t.service.typePage(21)).toEqual({ id: t.id });
    expect(t.pages).toHaveLength(3);
  });
  it('not from a hóa đơn or a photo taken away', async () => {
    const t = await start();
    await expect(t.service.typePage(22)).rejects.toThrow('là hóa đơn');
    await expect(t.service.typePage(23)).rejects.toThrow('Không có ảnh');
  });
  it('a line counts at once, with customer, hóa đơn and log; the same checks as approving', async () => {
    const t = await start();
    const before = t.lines.length;
    await expect(t.service.addLine(t.id, 1, input(), owner)).rejects.toThrow('chọn ngày');
    await t.service.setDate(t.id, new Date('2026-12-23'), owner);
    await expect(t.service.addLine(t.id, 1, input({ cash: null }), owner)).rejects.toThrow('chưa có số tiền');
    await expect(t.service.addLine(t.id, 1, input({ phone: '123' }), owner)).rejects.toThrow('số điện thoại');
    expect([t.lines.length, t.logs, t.customers]).toEqual([before, [], []]); // nothing half saved
    const { id } = await t.service.addLine(t.id, 1, input({ billId: 11 }), owner);
    expect(t.lines.at(-1)).toMatchObject({ id, pageId: t.id, rowNo: 1, status: 'confirmed', cash: 180_000, isBill: false, reasons: [], customerId: t.customers[0].id });
    expect(t.bills[0]).toMatchObject({ lineId: id, status: 'confirmed' });
    expect(t.logs.at(-1)).toMatchObject({ lineId: id, userId: 7, action: 'confirm', changes: { cash: [null, 180_000], plate: [null, '10001'] } });
  });
  it('the same line sent twice is one line, and a page the software read takes none', async () => {
    const t = await start();
    await t.service.setDate(t.id, new Date('2026-12-23'), owner);
    await t.service.addLine(t.id, 1, input(), owner);
    await expect(t.service.addLine(t.id, 1, input(), owner)).rejects.toMatchObject({ status: 409 });
    await t.service.addLine(t.id, 2, input(), owner); // the same customer twice on one day does happen
    expect(t.lines.filter((l) => l.pageId === t.id).map((l) => l.rowNo)).toEqual([1, 2]);
    await expect(t.service.addLine(1, 4, input(), owner)).rejects.toThrow('do phần mềm đọc');
    expect(() => parseRowNo({ rowNo: '1' })).toThrow();
    expect(parseRowNo({ rowNo: 3 })).toBe(3);
  });
  it('goes back to the software only while nothing was typed', async () => {
    const t = await start();
    await t.service.untype(t.id);
    expect(t.pages).toHaveLength(2);
    const { id } = await t.service.typePage(21);
    await t.service.setDate(id, new Date('2026-12-23'), owner);
    await t.service.addLine(id, 1, input(), owner);
    await expect(t.service.untype(id)).rejects.toThrow('đã có dòng');
    await expect(t.service.untype(1)).rejects.toThrow('do phần mềm đọc');
  });
});

describe('a page sent twice', () => {
  /** Line 1 counts on page 1, with hóa đơn 11; line 5 is the same customer with another amount, on page 3 of that day. */
  const both = async () => {
    const t = setup();
    await t.service.confirm(1, input({ billId: 11 }), owner);
    t.pages.push({ id: 3, branchId: 1, date: new Date('2026-12-20') });
    t.lines.push({ ...t.lines[0], id: 5, pageId: 3, cash: 280_000, status: 'draft', reasons: ['changed'], customerId: null, vehicleId: null, confirmedAt: null });
    return t;
  };
  it('Dùng số mới: the old line goes in the same step, the hóa đơn moves along, both are logged', async () => {
    const t = await both();
    await t.service.confirm(5, input({ cash: 280_000, replaces: 1 }), owner);
    expect(t.lines[0]).toMatchObject({ status: 'removed', customerId: null, confirmedAt: null });
    expect(t.lines.at(-1)).toMatchObject({ status: 'confirmed', cash: 280_000, customerId: t.customers[0].id });
    expect(t.lines.at(-1)).not.toHaveProperty('replaces');
    expect([t.customers.length, t.vehicles.length]).toEqual([1, 1]);
    expect(t.bills[0]).toMatchObject({ lineId: 5, status: 'confirmed' });
    expect(t.logs.filter((l) => l.lineId === 1).at(-1)).toMatchObject({ action: 'remove', changes: { replacedBy: 5 } });
  });
  it('nothing changes when the new line cannot be approved, or the old one is not that page any more', async () => {
    const t = await both();
    await expect(t.service.confirm(5, input({ cash: null, replaces: 1 }), owner)).rejects.toThrow('chưa có số tiền');
    for (const replaces of [4, 5, 99]) await expect(t.service.confirm(5, input({ replaces }), owner)).rejects.toThrow('Dòng cũ');
    t.lines[0].status = 'removed';
    await expect(t.service.confirm(5, input({ replaces: 1 }), owner)).rejects.toThrow('Dòng cũ');
    expect(t.lines.at(-1)!.status).toBe('draft');
  });
  it('Bỏ cả trang: all or none, only waiting lines of one page', async () => {
    const t = setup();
    await expect(t.service.removeMany([1, 4], owner)).rejects.toThrow('Không tìm thấy');
    await t.service.removeMany([1, 2], owner);
    expect(t.lines.slice(0, 3).map((l) => l.status)).toEqual(['removed', 'removed', 'draft']);
    expect(t.bills[1]).toMatchObject({ lineId: null, status: 'draft' });
    await expect(t.service.removeMany([2, 3], owner)).rejects.toThrow('đã được xử lý');
    expect(t.lines[2].status).toBe('draft');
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
  it('reopening keeps a customer and a bike that a person entered', async () => {
    const t = setup();
    t.customers.push({ id: 50, phone: '0900000001', name: 'Anh B', byHand: true });
    t.vehicles.push({ id: 60, customerId: 50, plate: '10001', bike: 'Vision', byHand: true });
    await t.service.confirm(1, input(), owner);
    expect(t.lines[0]).toMatchObject({ customerId: 50, vehicleId: 60 });
    await t.service.reopen(1, owner);
    expect([t.lines[0].customerId, t.customers.length, t.vehicles.length]).toEqual([null, 1, 1]);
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
  it('a removed hóa đơn waits again, without a line and not approved, and it is logged; twice is refused', async () => {
    const t = setup();
    await expect(t.service.reopenBill(11, owner)).rejects.toThrow('đã được mở lại');
    await t.service.removeBill(11, owner);
    await t.service.reopenBill(11, owner);
    expect(t.bills[0]).toMatchObject({ status: 'draft', lineId: null, reasons: ['not_in_ledger'] });
    expect(t.logs.map((l) => [l.billId, l.userId, l.action])).toEqual([[11, 7, 'remove'], [11, 7, 'reopen']]);
    await expect(t.service.reopenBill(11, owner)).rejects.toThrow('đã được mở lại');
    await expect(t.service.reopenBill(99, owner)).rejects.toThrow('Không tìm thấy');
    // A person can join it like any other.
    await t.service.confirm(1, input({ billId: 11 }), owner);
    expect(t.bills[0]).toMatchObject({ status: 'confirmed', lineId: 1 });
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

it('the list: an old page that still waits is never pushed out by newer ones that are done', async () => {
  const branch = { code: 'CN01', name: 'A' };
  const page = (id: number, o: Row = {}, ...status: string[]): Row => ({ id, branch, byHand: false, date: null, photo: { uploadedAt: new Date() }, lines: status.map((s) => ({ status: s, reasons: [], cash: 1000, transfer: null })), ...o });
  const all = [page(1, {}, 'confirmed', 'draft'), page(2, { byHand: true }), ...Array.from({ length: 400 }, (_, i) => page(10 + i, {}, 'confirmed')), page(500, {}, 'draft')];
  // Reads the filters the way the database does, so a wrong one is found here.
  const open = (p: Row, w: Row) => w.OR.some((o: Row) => (o.lines.some ? p.lines.some((l: Row) => l.status === o.lines.some.status) : p.byHand === o.byHand && p.lines.length === 0));
  const findMany = async ({ where: w, take }: Row) => all.filter((p) => (w.NOT ? !open(p, w.NOT) : open(p, w))).sort((a, b) => b.id - a.id).slice(0, take);
  const service = new ReviewService({ ledgerPage: { findMany }, repairBill: { findMany: async () => [], count: async () => 412 } } as unknown as PrismaService, {} as Drive, {} as LedgerService);
  const { pages, billsTotal } = await service.list();
  expect(pages.slice(0, 3).map((p) => [p.id, p.draft])).toEqual([[500, 1], [2, 0], [1, 1]]);
  expect([pages.length, new Set(pages.map((p) => p.id)).size, pages.at(-1)!.id, billsTotal]).toEqual([303, 303, 110, 412]);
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
    expect(parseLine({ plate: ' 284.13 ', phone: '0900 000 001', bike: '', work: ' Nhớt ', cash: 0, transfer: 5000 })).toEqual({ plate: '28413', phone: '0900000001', bike: null, work: 'Nhớt', cash: null, transfer: 5000, billId: null, replaces: null });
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

describe('correcting a hóa đơn', () => {
  const same = [{ no: 1, work: null, amount: 300_000 }, { no: 2, work: 'Nhớt', amount: 100_000 }];
  const text = { items: [{ ...same[0], work: 'Bố thắng' }, same[1]], notes: 'Lốp mòn' };
  it('words: saves and logs only what changed, and touches no status, line or warning', async () => {
    for (const status of ['draft', 'confirmed']) {
      const t = setup();
      Object.assign(t.bills[1], { status });
      const line = structuredClone(t.lines[1]);
      await t.service.editBill(12, text, owner);
      expect(t.bills[1]).toMatchObject({ status, lineId: 2, notes: 'Lốp mòn', items: [{ no: 1, work: 'Bố thắng', amount: 300_000 }, { no: 2, work: 'Nhớt', amount: 100_000 }] });
      expect(t.lines[1]).toEqual(line);
      expect(t.logs).toMatchObject([{ billId: 12, userId: 7, action: 'edit', changes: { 'work 1': [null, 'Bố thắng'], notes: [null, 'Lốp mòn'] } }]);
      expect(Object.keys(t.logs[0].changes as object)).toHaveLength(2);
      await t.service.editBill(12, text, owner);
      expect(t.logs).toHaveLength(1);
    }
  });
  it('price: the warnings follow the new price, but the line still waits for a person', async () => {
    const t = setup(); // line 2 is 180.000, its hóa đơn 400.000
    t.lines[1].reasons = ['bill_amount'];
    const price = (amount: number | null) => t.service.editBill(12, { items: [{ ...same[0], amount }, same[1]], notes: null }, owner);
    await price(80_000);
    expect(t.lines[1]).toMatchObject({ status: 'draft', cash: 180_000, reasons: ['bill_edited'] });
    expect(t.logs[0].changes).toEqual({ 'amount 1': [300_000, 80_000] });
    await price(null);
    expect(t.lines[1].reasons).toEqual(['bill_amount']);
    t.bills[1].writtenTotal = 170_000;
    await price(0);
    expect(t.lines[1].reasons).toEqual(['bill_amount', 'bill_total']);
    expect(t.customers).toEqual([]);
  });
  it('day and plate: the warnings follow, the line still waits, and what is left out is not touched', async () => {
    const t = setup(); // page 1 is of 20/12, line 2 has plate 10002
    Object.assign(t.bills[1], { date: new Date('2026-02-24'), plate: '10003' });
    t.lines[1].reasons = ['page_total', 'bill_date', 'bill_plate'];
    const edit = (o: Row) => t.service.editBill(12, { items: same, notes: null, ...o }, owner);
    await edit({ date: new Date('2026-12-20') });
    expect(t.bills[1]).toMatchObject({ date: new Date('2026-12-20'), plate: '10003', status: 'draft', reasons: ['page_total', 'bill_plate'] });
    expect(t.lines[1]).toMatchObject({ status: 'draft', cash: 180_000, reasons: ['page_total', 'bill_plate'] });
    expect(t.logs).toMatchObject([{ billId: 12, action: 'edit', changes: { date: ['2026-02-24', '2026-12-20'] } }]);
    t.lines[1].reasons = ['bill_plate'];
    await edit({ plate: '10002' });
    expect(t.lines[1].reasons).toEqual(['bill_edited']);
    await edit({ date: new Date('2026-12-19') });
    expect(t.lines[1].reasons).toEqual(['bill_date']);
    await edit({ date: null });
    expect([t.bills[1].date, t.lines[1].reasons]).toEqual([null, ['bill_edited']]);
    await edit({});
    expect(t.logs).toHaveLength(4);
  });
  it('a day the software was not sure of: filled in by a person, the warning goes, also on a hóa đơn without a line', async () => {
    const t = setup();
    for (const b of t.bills) b.reasons = ['bill_date_unsure', 'not_in_ledger'];
    t.lines[1].reasons = ['bill_date_unsure'];
    const input = { items: same, notes: null, date: new Date('2026-12-20') };
    await t.service.editBill(12, input, owner);
    await t.service.editBill(11, input, owner);
    expect([t.lines[1].reasons, t.bills[1].reasons, t.bills[0].reasons]).toEqual([['bill_edited'], ['bill_edited'], ['not_in_ledger']]);
  });
  it('approving fills what could not be read on the hóa đơn; a day that came from the page moves with it', async () => {
    const t = setup();
    Object.assign(t.bills[0], { plate: null, bike: null, date: null });
    await t.service.confirm(1, input({ billId: 11 }), owner);
    expect(t.bills[0]).toMatchObject({ plate: '10001', bike: 'Vision', date: new Date('2026-12-20') });
    expect(t.autos).toMatchObject([{ billId: 11, action: 'auto', changes: { plate: [null, '10001'], bike: [null, 'Vision'], date: [null, '2026-12-20'] } }]);
    await t.service.setDate(1, new Date('2026-12-21'), owner);
    expect(t.bills[0].date).toEqual(new Date('2026-12-21'));
    // A day that was read stays.
    const u = setup();
    Object.assign(u.bills[0], { date: new Date('2026-12-20') });
    await u.service.confirm(1, input({ billId: 11 }), owner);
    await u.service.setDate(1, new Date('2026-12-21'), owner);
    expect(u.bills[0].date).toEqual(new Date('2026-12-20'));
  });
  it('what the software corrected is told from the first reading to now, until a person changes it', () => {
    const logs = [{ changes: { plate: ['10007', '10001'], date: [null, '2026-12-21'] } }, { changes: { bike: ['V 100', 'W100'] } }];
    expect(corrected('bill', logs, { plate: '10001', bike: 'W100', phone: null, date: '2026-12-21' })).toEqual([
      { on: 'bill', what: 'plate', from: '10007', to: '10001' },
      { on: 'bill', what: 'bike', from: 'V 100', to: 'W100' },
      { on: 'bill', what: 'date', from: null, to: '2026-12-21' },
    ]);
    expect(corrected('bill', logs, { plate: '10008' })).toEqual([]);
    expect(corrected('bill', [...logs, { changes: { plate: ['10001', '10007'] } }], { plate: '10007' })).toEqual([]);
  });
  it('after the day is chosen the rules run once more and say how many lines count now; a failure there does not lose the day', async () => {
    const t = setup();
    t.ledger.process.mockImplementationOnce(async () => void (t.lines[0].status = 'confirmed'));
    expect(await t.service.setDate(1, new Date('2026-12-21'), owner)).toEqual({ id: 1, counted: 1 });
    expect(t.ledger.process).toHaveBeenCalledWith(1, new Set());
    expect(await t.service.setDate(1, new Date('2026-12-21'), owner)).toEqual({ id: 1, counted: 0 });
    expect(t.ledger.process).toHaveBeenCalledTimes(1);
    t.ledger.process.mockRejectedValueOnce(new Error('x'));
    expect(await t.service.setDate(1, new Date('2026-12-22'), owner)).toEqual({ id: 1, counted: 0 });
    expect(t.pages[0].date).toEqual(new Date('2026-12-22'));
  });
  it('another day for the page: the warning about the day of the hóa đơn comes and goes', async () => {
    const t = setup();
    Object.assign(t.bills[1], { date: new Date('2026-12-21') });
    t.lines[1].reasons = ['no_phone', 'bill_date'];
    await t.service.setDate(1, new Date('2026-12-21'), owner);
    expect([t.lines[1].reasons, t.bills[1].reasons, t.lines[0].reasons]).toEqual([['no_phone'], ['no_phone'], ['page_date']]);
    await t.service.setDate(1, new Date('2026-12-22'), owner);
    expect(t.lines[1].reasons).toEqual(['no_phone', 'bill_date']);
    t.lines[1].reasons = ['bill_date'];
    await t.service.setDate(1, new Date('2026-12-21'), owner);
    expect(t.lines[1]).toMatchObject({ status: 'draft', reasons: ['page_date'] });
  });
  it('a line already approved keeps its money', async () => {
    const t = setup();
    await t.service.confirm(2, input({ billId: 12 }), owner);
    const line = structuredClone(t.lines[1]);
    await t.service.editBill(12, { items: [{ ...same[0], amount: 999_000 }, same[1]], notes: null }, owner);
    expect(t.lines[1]).toEqual(line);
  });
  it('not for a removed hóa đơn or an item that is not there', async () => {
    const t = setup();
    await expect(t.service.editBill(11, { items: [text.items[0], { no: 9, work: 'y', amount: null }], notes: null }, owner)).rejects.toThrow('đã thay đổi');
    t.bills[0].status = 'removed';
    await expect(t.service.editBill(11, text, owner)).rejects.toThrow('đã bị bỏ');
    expect([t.bills[0].items[0].work, t.logs]).toEqual([null, []]);
  });
  it('an empty box = nothing written, 0 = free, only whole thousands', () => {
    expect(parseBill({ items: [{ no: 1, work: '  ', amount: 0 }, { no: 2, work: ' Nhớt ' }, { no: 3, work: null, amount: 5000 }], notes: '' })).toEqual({ items: [{ no: 1, work: null, amount: 0 }, { no: 2, work: 'Nhớt', amount: null }, { no: 3, work: null, amount: 5000 }], notes: null });
    const one = (o: object) => ({ items: [{ no: 1, work: 'x', amount: null, ...o }] });
    const now = Date.parse('2026-12-24T03:00:00Z');
    const extra = (o: object) => parseBill({ items: [], notes: null, ...o }, now);
    expect([extra({ date: '2026-12-21', plate: ' 100.02 ' }), extra({ date: null, plate: '' }), extra({})]).toEqual([{ items: [], notes: null, date: new Date('2026-12-21'), plate: '10002' }, { items: [], notes: null, date: null, plate: null }, { items: [], notes: null }]);
    expect(() => extra({ date: '2016-12-21' })).toThrow('Ngày của hóa đơn đang là 21/12/2016, đã quá 1 năm. Hãy xem lại năm.');
    expect('date' in extra({}) || 'plate' in extra({})).toBe(false);
    for (const o of [{ date: '2026-12-25' }, { date: '2016-12-11' }, { date: '2026-02-31' }, { date: 5 }, { plate: '123' }, { plate: '59X1' }, { plate: 5 }]) expect(() => extra(o)).toThrow();
    for (const bad of [null, {}, { items: 'x' }, { items: [null] }, one({ no: 0 }), one({ work: 5 }), one({ work: 'x'.repeat(1001) }), one({ amount: 1500 }), one({ amount: -1000 }), one({ amount: '5' }), one({ amount: 600_000_000 }), { items: [...one({}).items, ...one({}).items] }]) expect(() => parseBill(bad)).toThrow();
  });
});

it('a line asked about because of its phone shows the known one; a completely different phone is not a question any more', async () => {
  const line = (id: number, plate: string, phone: string, status = 'draft') => ({ id, rowNo: id, plate, phone, bike: null, work: null, isBill: false, cash: 1000, transfer: null, status, reasons: ['page_date', 'other_phone'], customerId: null, bill: null, reviews: [] });
  const lines = [line(1, '10001', '0900000001'), line(2, '10002', '0900000002'), line(3, '10003', '0900000003')];
  const db = {
    ledgerPage: { findFirst: async () => ({ id: 1, branchId: 1, branch: { code: 'CN01', name: '' }, photoId: 5, date: null, photo: { uploadedAt: new Date() }, lines }) },
    repairBill: { findMany: async () => [] },
    vehicle: { findMany: async () => [{ plate: '10001', bike: 'Vision', customer: { phone: '0900000007' } }, { plate: '10002', bike: null, customer: { phone: '0911222333' } }, { plate: '10003', bike: null, customer: { phone: '0900000009' } }, { plate: '10003', bike: null, customer: { phone: '0900000003' } }] },
  };
  const page = await new ReviewService(db as unknown as PrismaService, {} as Drive, {} as LedgerService).page(1);
  expect(page.lines.map((l) => [l.near, l.reasons])).toEqual([[{ phone: '0900000007', bike: 'Vision' }, ['page_date', 'other_phone']], [null, ['page_date']], [null, ['page_date']]]);
});

it('waiting lines whose hóa đơn came in at another branch say where; other money or a line that counts does not', async () => {
  const line = (id: number, o: Row = {}) => ({ id, rowNo: id, plate: `1000${id}`, phone: null, bike: null, cash: 100_000, transfer: 50_000, status: 'draft', reasons: ['no_total'], customerId: null, bill: null, reviews: [], ...o });
  const lines = [line(1), line(2), line(3), line(4, { status: 'confirmed' }), line(5, { plate: null })];
  const there = (id: number, total: number) => ({ id, plate: `1000${id}`, writtenTotal: total, items: [{ amount: total }], branch: { code: 'CN21' }, line: { page: { id: 9, date: new Date('2026-12-23') } } });
  const asked: Row[] = [];
  const findMany = async ({ where }: Row) => (where.branchId === 1 ? [] : (asked.push(where), [there(1, 150_000), there(2, 150_000), there(3, 90_000), there(4, 150_000)]));
  const db = { ledgerPage: { findFirst: async () => ({ id: 1, branchId: 1, branch: { code: 'CN02', name: '' }, photoId: 5, date: null, photo: { uploadedAt: new Date() }, lines }) }, repairBill: { findMany } };
  const page = await new ReviewService(db as unknown as PrismaService, {} as Drive, {} as LedgerService).page(1);
  expect(page.elsewhere).toEqual([{ branch: 'CN21', pageId: 9, date: '2026-12-23', lineIds: [1, 2] }]);
  expect(asked[0]).toMatchObject({ branchId: { not: 1 }, status: { not: 'removed' }, plate: { in: ['10001', '10002', '10003'] } });
});

it('the number in the menu is the pages that wait and the photos to sort, not lines or loose hóa đơn', async () => {
  const asked: Row[] = [];
  const db = { ledgerPage: { count: async ({ where }: Row) => (asked.push(where), where.OR || where.lines ? 2 : 9) }, repairBill: { count: async () => 7 }, photo: { count: async () => 1 } };
  expect(await new ReviewService(db as unknown as PrismaService, {} as Drive, {} as LedgerService).count()).toEqual({ todo: 3, any: true });
  expect(JSON.stringify(asked[0])).toContain('"status":"draft"');
});

it('a plate that differs in one digit is asked about until a person approves the line', async () => {
  const bill = { id: 1, photoId: 6, plate: '10007', date: null, items: [], reviews: [], reasons: [], writtenTotal: null };
  const line = (o: Row) => ({ id: 1, rowNo: 1, plate: '10001', phone: null, bike: null, cash: 1, transfer: null, status: 'confirmed', reasons: [], customerId: null, bill, reviews: [], ...o });
  const lines = [line({}), line({ reviews: [{ action: 'confirm', changes: {} }] }), line({ status: 'draft', reasons: ['bill_plate'] }), line({ plate: '10007' }), line({ plate: '10099' }), line({ bill: null }), line({ bill: { ...bill, plate: '10001', reviews: [{ changes: { plate: ['10007', '10001'] } }] } }), line({ bill: { ...bill, plate: '10001', reviews: [{ changes: { plate: [null, '10001'] } }] } })];
  const db = { ledgerPage: { findFirst: async () => ({ id: 1, branchId: 1, branch: { code: 'CN01', name: '' }, photoId: 5, date: null, photo: { uploadedAt: new Date() }, lines }) }, repairBill: { findMany: async () => [] } };
  const page = await new ReviewService(db as unknown as PrismaService, {} as Drive, {} as LedgerService).page(1);
  expect(page.lines.map((l) => l.unsurePlate)).toEqual(['10007', null, null, null, null, null, '10007', null]);
});

it('a line with another amount than on the page sent before shows that amount; a line left out there does not get in the way', async () => {
  const line = (id: number, o: Row) => ({ id, rowNo: id, plate: '10001', phone: '0900000001', bike: null, work: null, isBill: false, cash: 100_000, transfer: null, status: 'draft', reasons: [], customerId: null, bill: null, reviews: [], ...o });
  // The customer paid twice on the first page: 100 and 180. The second photo says 100 and 280.
  const lines = [line(1, { status: 'removed', reasons: ['already'] }), line(2, { cash: 280_000, reasons: ['changed'] })];
  const first = [line(11, { status: 'confirmed' }), line(12, { status: 'confirmed', cash: 180_000 })];
  const sent = new Date('2026-12-20T05:05:00Z');
  const asked: Row[] = [];
  const db = {
    ledgerPage: {
      findFirst: async () => ({ id: 1, branchId: 1, branch: { code: 'CN01', name: '' }, photoId: 5, date: new Date('2026-12-20'), writtenIncome: 380_000, photo: { uploadedAt: new Date('2026-12-20T14:00:00Z') }, lines }),
      findMany: async ({ where }: Row) => (asked.push(where), [{ id: 8, date: new Date('2026-12-20'), writtenIncome: 280_000, photo: { uploadedAt: sent }, lines: first }]),
    },
    ledgerLine: { findMany: async () => [...first] },
    repairBill: { findMany: async () => [] },
  };
  const page = await new ReviewService(db as unknown as PrismaService, {} as Drive, {} as LedgerService).page(1);
  expect(page.lines.map((l) => l.before)).toEqual([null, { id: 12, amount: 180_000 }]);
  // The page itself is named, looked for in the same store, two weeks back.
  expect(page.sentBefore).toEqual({ id: 8, date: '2026-12-20', uploadedAt: sent });
  expect(asked).toMatchObject([{ branchId: 1, id: { not: 1 }, photo: { uploadedAt: { gte: new Date('2026-12-06T14:00:00Z') } } }]);
});
