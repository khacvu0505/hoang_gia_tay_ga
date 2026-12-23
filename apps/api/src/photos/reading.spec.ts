// Reading and saving, with a fake OpenAI, a fake Drive and a small fake database. Nothing leaves this machine.
import type { PrismaService } from '../prisma/prisma.service.js';
import type { BillReading, PageReading } from './check.js';
import { type Drive, DriveError } from './drive.js';
import { dayOf, LedgerService } from './ledger.service.js';
import { costUsd, MODEL, Reader, ReaderAgain, ReaderStop, type Reading } from './reader.js';
import { ReadingService } from './reading.service.js';

const NOW = new Date();
const DAY = new Date(NOW.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
// A row of any fake table.
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Just enough of Prisma for these services. Unique keys are enforced where the code relies on them. */
function fakeDb() {
  const t: Record<string, Row[]> = { photo: [], read: [], page: [], line: [], bill: [], customer: [], vehicle: [] };
  let id = 0;
  const add = (name: string, row: Row) => (t[name].push({ id: ++id, ...row }), t[name].at(-1)!);
  const upsert = (name: string, same: (r: Row) => boolean, create: Row) => t[name].find(same) ?? add(name, create);
  const update = (name: string) => async ({ where, data }: Row) => Object.assign(t[name].find((r) => r.id === where.id)!, data);
  const db: Row = {
    $transaction: (f: (tx: Row) => unknown) => f(db),
    $executeRaw: async () => 0,
    photo: {
      findMany: async ({ where, include }: Row) =>
        t.photo.filter((p) => !where || p.branchId === where.branchId).map((p) => {
          const reads = t.read.filter((r) => r.photoId === p.id && (!include || r.error === null));
          const page = t.page.find((x) => x.photoId === p.id) ?? null;
          const bill = t.bill.find((x) => x.photoId === p.id) ?? null;
          const counted = (r: Row) => ({ ...r, _count: { reviews: r.reviewed ? 1 : 0 } });
          return { ...p, reads: include ? reads.slice(0, 2) : reads, page: page && { ...page, lines: t.line.filter((l) => l.pageId === page.id).map(counted) }, bill: bill && counted(bill) };
        }),
    },
    photoRead: {
      create: async ({ data }: Row) => add('read', data),
      groupBy: async () => [{ model: MODEL, _sum: { tokensIn: t.read.reduce((s, r) => s + r.tokensIn, 0), tokensOut: t.read.reduce((s, r) => s + r.tokensOut, 0) } }],
    },
    ledgerPage: { create: async ({ data }: Row) => add('page', data) },
    ledgerLine: {
      create: async ({ data }: Row) => add('line', data),
      update: update('line'),
      groupBy: async () => ['draft', 'confirmed'].map((status) => ({ status, _count: t.line.filter((l) => l.status === status).length })),
    },
    repairBill: {
      create: async ({ data }: Row) => {
        if (data.lineId && t.bill.some((b) => b.lineId === data.lineId)) throw new Error('unique line_id');
        return add('bill', data);
      },
      update: update('bill'),
      updateMany: async ({ where, data }: Row) => t.bill.filter((b) => where.photoId.in.includes(b.photoId)).forEach((b) => Object.assign(b, data)),
    },
    customer: { upsert: async ({ where, create }: Row) => upsert('customer', (c) => c.phone === where.phone, create), update: update('customer') },
    vehicle: {
      upsert: async ({ create }: Row) => upsert('vehicle', (v) => v.customerId === create.customerId && v.plate === create.plate, create),
      update: update('vehicle'),
      findMany: async ({ where }: Row) => t.vehicle.filter((v) => where.plate.in.includes(v.plate)).map((v) => ({ plate: v.plate, customer: t.customer.find((c) => c.id === v.customerId) })),
    },
  };
  const photo = (kind: string, driveId: string, branchId = 1, mimeType = 'image/jpeg') => add('photo', { kind, driveId, branchId, mimeType, uploadedAt: NOW });
  return { db: db as unknown as PrismaService, t, photo };
}

const small: PageReading['lines'][number] = { row: 1, plate: '10001', phone: '0900000001', bike: 'Vision', service: 'Nhớt máy', is_bill: false, cash: 180, transfer: null, unclear: [] };
const big: PageReading['lines'][number] = { ...small, row: 2, plate: '10002', phone: '0900000002', service: 'Bill', is_bill: true, cash: null, transfer: 1400 };
const PAGE: PageReading = { date: DAY, lines: [small, big], written_cash_total: 180, written_transfer_total: 1400, written_income_total: 1580, written_expense_total: null };
const BILL: BillReading = { serial: '001', date: DAY, plate: '10002', phone: '0900000002', bike: null, customer_name: 'Chị A', items: [{ work: 'Bộ nồi', amount: 1100 }, { work: null, amount: 300 }], written_total: 1400, notes: 'Lốp gào', unclear: [] };
const ok = (payload: object): Reading => ({ payload, error: null, tokensIn: 4000, tokensOut: 800 });

/** `answers`: by Drive id, what the model says (or throws). */
function setup(answers: Record<string, Reading | Error>) {
  const { db, t, photo } = fakeDb();
  const asked: string[] = [];
  const drive = { download: async (id: string) => (id === 'gone' ? null : Buffer.from(id)) };
  const reader = {
    configured: true,
    read: async (_kind: string, _mime: string, image: Buffer) => {
      asked.push(image.toString());
      const a = answers[image.toString()];
      if (a instanceof Error) throw a;
      return a;
    },
  };
  const service = new ReadingService(db, drive as unknown as Drive, reader as unknown as Reader, new LedgerService(db));
  return { service, t, photo, asked, drive };
}
const lines = (t: Record<string, Row[]>) => t.line.map((l) => [l.rowNo, l.status, l.reasons.join()]);

afterEach(() => vi.unstubAllEnvs());

describe('reading', () => {
  it('page twice, hóa đơn once; then lines, hóa đơn, customers and bikes are saved', async () => {
    const { service, t, photo, asked } = setup({ p: ok(PAGE), b: ok(BILL) });
    photo('so_thu', 'p');
    photo('hoa_don', 'b');
    await service.start();
    expect([...asked].sort()).toEqual(['b', 'p', 'p']);
    expect(lines(t)).toEqual([[1, 'confirmed', ''], [2, 'confirmed', '']]);
    expect(t.line[1]).toMatchObject({ transfer: 1_400_000, cash: null });
    expect(t.bill).toMatchObject([{ status: 'confirmed', lineId: t.line[1].id, writtenTotal: 1_400_000, notes: 'Lốp gào' }]);
    expect(t.customer.map((c) => [c.phone, c.name])).toEqual([['0900000001', null], ['0900000002', 'Chị A']]);
    expect(t.vehicle.map((v) => v.plate)).toEqual(['10001', '10002']);
    expect(await service.status()).toMatchObject({ on: true, photos: 2, read: 2, failed: 0, confirmed: 2, draft: 0, problem: null, limitUsd: 10 });
    await service.start();
    expect([asked.length, t.line.length, t.bill.length]).toEqual([3, 2, 1]);
  });

  it('a hóa đơn that comes later settles its line; what a person decided stays', async () => {
    const { service, t, photo } = setup({ p: ok(PAGE), b: ok(BILL), again: ok(BILL) });
    photo('so_thu', 'p');
    await service.start();
    expect(lines(t)).toEqual([[1, 'confirmed', ''], [2, 'draft', 'no_bill']]);
    expect(t.customer).toHaveLength(1);
    photo('hoa_don', 'b');
    await service.start();
    expect(lines(t)[1]).toEqual([2, 'confirmed', '']);
    expect(t.customer).toHaveLength(2);
    // The same paper photographed again: the settled pair is not touched, the new one waits.
    photo('hoa_don', 'again');
    await service.start();
    expect(lines(t)[1]).toEqual([2, 'confirmed', '']);
    expect(t.bill.map((b) => [b.status, b.lineId, b.reasons])).toEqual([['confirmed', t.line[1].id, []], ['draft', null, ['two_bills']]]);
  });

  it('a line removed or corrected by the manager is never changed back', async () => {
    for (const mark of [{ status: 'removed' }, { reviewed: true, cash: 5 }]) {
      const { service, t, photo } = setup({ p: ok(PAGE), b: ok(BILL) });
      photo('so_thu', 'p');
      await service.start();
      Object.assign(t.line[1], mark);
      const before = { ...t.line[1] };
      photo('hoa_don', 'b');
      await service.start();
      expect(t.line[1]).toEqual(before);
      expect(t.bill[0].status).toBe('draft');
    }
  });

  it('stops at the monthly limit, and a limit that is not a number means off', async () => {
    vi.stubEnv('PHOTO_READ_LIMIT_USD', '0.03'); // two readings of 0.016
    const { service, asked, photo } = setup(Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((k) => [k, ok(BILL)])));
    for (const k of 'abcdefghij') photo('hoa_don', k);
    await service.start();
    expect(asked.length).toBeLessThan(10); // the limit plus at most the calls already on their way
    expect((await service.status()) as object).toMatchObject({ problem: 'Đã chạm mức trần 0.03 USD của tháng này.' });
    const before = asked.length;
    await service.start();
    expect(asked.length).toBe(before);
    for (const bad of ['0', '-5', '10 USD']) {
      vi.stubEnv('PHOTO_READ_LIMIT_USD', bad);
      expect(await service.status()).toEqual({ on: false });
    }
  });

  it('a wrong key stops the run without blaming the photos', async () => {
    const { service, t, photo } = setup({ b: new ReaderStop('Khóa sai') });
    photo('hoa_don', 'b');
    await service.start();
    expect(t.read).toEqual([]);
    expect(await service.status()).toMatchObject({ problem: 'Khóa sai', read: 0, failed: 0 });
  });

  it('an outage is tried again later; a photo that cannot be read is given up after 3 times', async () => {
    const { service, t, photo, asked, drive } = setup({ away: new ReaderAgain('x'), bad: { payload: null, error: 'mờ', tokensIn: 1, tokensOut: 1 } });
    photo('hoa_don', 'away');
    photo('hoa_don', 'bad');
    photo('hoa_don', 'gone');
    for (let i = 0; i < 5; i++) await service.start();
    expect([asked.filter((a) => a === 'away').length, asked.filter((a) => a === 'bad').length]).toEqual([5, 3]);
    expect(t.read.filter((r) => r.error === 'Ảnh không còn trên Drive.')).toHaveLength(3);
    expect(await service.status()).toMatchObject({ read: 0, failed: 2 });
    drive.download = async () => Promise.reject(new DriveError('mất mạng'));
    await service.start();
    expect(t.read).toHaveLength(6);
  });

  it('a page whose second reading fails goes on with one, as Drafts', async () => {
    let n = 0;
    const { service, t, photo } = setup({ get p() { return n++ === 0 ? ok(PAGE) : { payload: null, error: 'mờ', tokensIn: 0, tokensOut: 0 }; } } as Record<string, Reading>);
    photo('so_thu', 'p');
    for (let i = 0; i < 4; i++) await service.start();
    expect(lines(t)).toEqual([[1, 'draft', 'readings_differ'], [2, 'draft', 'no_bill']]);
  });

  it('only real days are saved', () => {
    expect([null, 'x', '2026-02-31', '2026-13-01'].map(dayOf)).toEqual([null, null, null, null]);
    expect(dayOf('2026-12-22')?.toISOString()).toBe('2026-12-22T00:00:00.000Z');
  });
});

describe('the OpenAI call', () => {
  const IMG = Buffer.from('img');
  const answer = (status: number, body: object | string) => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => (calls.push({ url, init }), new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })));
    return calls;
  };
  const done = (text: string, status = 'completed') => ({ status, usage: { input_tokens: 10, output_tokens: 5 }, output: [{ type: 'reasoning' }, { content: [{ type: 'output_text', text }] }] });
  beforeEach(() => vi.stubEnv('OPENAI_API_KEY', 'test-key'));
  afterEach(() => vi.unstubAllGlobals());

  it('sends one photo, asks not to keep it, and returns the answer with its cost', async () => {
    const calls = answer(200, done('{"serial":"001"}'));
    expect(await new Reader().read('hoa_don', 'image/jpeg', IMG)).toEqual({ payload: { serial: '001' }, error: null, tokensIn: 10, tokensOut: 5 });
    const body = JSON.parse(calls[0].init.body as string) as Row;
    expect([calls.length, body.store, body.model, body.input[0].content[1].detail]).toEqual([1, false, MODEL, 'original']);
    expect(costUsd(MODEL, 1e6, 1e6)).toBe(12);
    expect(costUsd('new-model', 1e6, 0)).toBe(10);
  });
  it('sends nothing without a key, or a picture it cannot read', async () => {
    const calls = answer(200, {});
    expect((await new Reader().read('hoa_don', 'image/heif', IMG)).error).toContain('HEIF');
    vi.stubEnv('OPENAI_API_KEY', ' ');
    await expect(new Reader().read('hoa_don', 'image/jpeg', IMG)).rejects.toThrow(ReaderStop);
    expect(calls).toEqual([]);
  });
  it('tells apart: stop, try later, this photo', async () => {
    const read = () => new Reader().read('hoa_don', 'image/jpeg', IMG);
    for (const s of [401, 403, 429]) {
      answer(s, { error: { message: 'Incorrect API key provided: test-key' } });
      const e = await read().catch((x: Error) => x);
      expect(e).toBeInstanceOf(ReaderStop);
      expect((e as Error).message).not.toContain('test-key');
    }
    answer(503, '<html>');
    await expect(read()).rejects.toThrow(ReaderAgain);
    answer(500, {});
    await expect(read()).rejects.toThrow(ReaderAgain);
    answer(400, {});
    expect((await read()).error).toBe('OpenAI báo lỗi 400.');
    answer(200, done('{"a":', 'incomplete'));
    expect(await read()).toMatchObject({ payload: null, tokensIn: 10 });
    answer(200, done('{"a":'));
    expect((await read()).error).toContain('sai định dạng');
  });
});
