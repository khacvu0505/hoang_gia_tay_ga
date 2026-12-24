// Reading and saving, with a fake OpenAI, a fake Drive and a small fake database. Nothing leaves this machine.
import type { PrismaService } from '../prisma/prisma.service.js';
import type { BillReading, PageReading } from './check.js';
import { type Drive, DriveError } from './drive.js';
import { dayOf, LedgerService } from './ledger.service.js';
import { costUsd, MODEL, Reader, ReaderAgain, ReaderBusy, ReaderStop, SORT_MODEL, sortedKind, type Reading } from './reader.js';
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
        t.photo.filter((p) => !p.skipped && (!include || (p.branchId === where.branchId && p.kind !== null))).map((p) => {
          const reads = t.read.filter((r) => r.photoId === p.id && (!include || r.error === null));
          const page = t.page.find((x) => x.photoId === p.id) ?? null;
          const bill = t.bill.find((x) => x.photoId === p.id) ?? null;
          // `reviewed` holds the action of the person's log, or true.
          const counted = (r: Row, not?: string) => ({ ...r, reviews: r.reviewed === 'reopen' ? [{ id: 1 }] : [], _count: { reviews: r.reviewed && r.reviewed !== not ? 1 : 0 } });
          return { ...p, branch: { code: 'CN01' }, reads, page: page && { ...page, lines: t.line.filter((l) => l.pageId === page.id).map((l) => counted(l)) }, bill: bill && counted({ ...bill, items: Array.isArray(bill.items) ? bill.items : [] }, include?.bill?.include?._count.select.reviews.where.action.not) };
        }),
      updateMany: async ({ where, data }: Row) => t.photo.filter((p) => p.id === where.id && p.kind === where.kind && !p.skipped).forEach((p) => Object.assign(p, data)),
    },
    photoFile: { findUnique: async ({ where }: Row) => t.photo.find((p) => p.id === where.photoId)?.file ?? null },
    photoRead: {
      create: async ({ data }: Row) => add('read', data),
      groupBy: async () => [{ model: MODEL, _sum: { tokensIn: t.read.reduce((s, r) => s + r.tokensIn, 0), tokensOut: t.read.reduce((s, r) => s + r.tokensOut, 0) } }],
    },
    ledgerPage: { create: async ({ data }: Row) => add('page', data) },
    ledgerLine: {
      create: async ({ data }: Row) => add('line', data),
      update: update('line'),
      groupBy: async ({ where }: Row) => {
        const seen = t.line.filter((l) => where?.page?.photoId?.not !== null || t.page.find((p) => p.id === l.pageId)?.photoId != null);
        return ['draft', 'confirmed'].map((status) => ({ status, _count: seen.filter((l) => l.status === status).length }));
      },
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
  const photo = (kind: string | null, driveId: string, branchId = 1, mimeType = 'image/jpeg') => add('photo', { kind, driveId, branchId, mimeType, uploadedAt: NOW });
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
    sort: async (_mime: string, image: Buffer) => {
      const a = answers[`sort:${image.toString()}`];
      asked.push(`sort:${image.toString()}`);
      if (a instanceof Error) throw a;
      return a;
    },
  };
  const service = new ReadingService(db, drive as unknown as Drive, reader as unknown as Reader, new LedgerService(db));
  service.pause = async () => {};
  return { service, t, photo, asked, drive };
}
const sorted = (type: string, soThu: boolean, table: boolean): Reading => ({ payload: { type, printed_so_thu: soThu, printed_item_table: table }, error: null, tokensIn: 430, tokensOut: 60 });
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
    // Sample rows have no photo, so they are not counted as read.
    t.page.push({ id: 900, photoId: null });
    t.line.push({ id: 900, pageId: 900, status: 'confirmed' });
    expect(await service.status()).toMatchObject({ on: true, photos: 2, read: 2, failed: 0, confirmed: 2, draft: 0, problem: null, limitUsd: 10 });
    await service.start();
    expect([asked.length, t.line.length, t.bill.length]).toEqual([3, 3, 1]);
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

  it('a hóa đơn that was corrected can still be joined later; one a person settled cannot', async () => {
    for (const [reviewed, status] of [['edit', 'confirmed'], ['fix', 'draft']]) {
      const { service, t, photo } = setup({ p: ok(PAGE), b: ok(BILL) });
      photo('hoa_don', 'b');
      await service.start();
      Object.assign(t.bill[0], { reviewed });
      photo('so_thu', 'p');
      await service.start();
      expect(t.bill[0].status).toBe(status);
    }
  });

  it('a hóa đơn that was removed and opened again approves nothing: it stays free and its line waits for a person', async () => {
    const { service, t, photo } = setup({ p: ok(PAGE), b: ok(BILL) });
    photo('hoa_don', 'b');
    await service.start();
    Object.assign(t.bill[0], { reviewed: 'reopen' });
    photo('so_thu', 'p');
    await service.start();
    expect(lines(t)[1]).toEqual([2, 'draft', 'no_bill']);
    expect(t.bill[0]).toMatchObject({ lineId: null, status: 'draft' });
  });

  it('a price a person corrected is compared with the sổ thu, but the line then waits for a person', async () => {
    const wrong = { ...BILL, items: [{ work: 'Bộ nồi', amount: 1000 }, BILL.items[1]] };
    const { service, t, photo } = setup({ p: ok(PAGE), b: ok(wrong) });
    photo('hoa_don', 'b');
    await service.start();
    Object.assign(t.bill[0], { reviewed: 'edit', items: [{ no: 1, amount: 1_100_000 }, { no: 2, amount: 300_000 }] });
    photo('so_thu', 'p');
    await service.start();
    expect(lines(t)[1]).toEqual([2, 'draft', 'bill_edited']);
    expect(t.bill[0]).toMatchObject({ lineId: t.line[1].id, status: 'draft' });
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

  it('what was lost is asked once more in the same run; a wrong key is not', async () => {
    for (const [error, times] of [[new ReaderAgain('sự cố'), 2], [new ReaderBusy('quá nhiều'), 2], [new ReaderStop('khóa sai'), 1]] as const) {
      const answers: Record<string, Reading | Error> = { b: error };
      const { service, t, photo, asked } = setup(answers);
      const pause = vi.fn(async () => {});
      service.pause = pause;
      photo('hoa_don', 'b');
      await service.start();
      expect([asked.length, pause.mock.calls.length, service.state().problem]).toEqual([times, times - 1, error.message]);
      service.pause = async () => void (answers.b = ok(BILL)); // back again during the wait
      await service.start();
      if (times === 2) expect([service.state().problem, t.bill.length]).toEqual([null, 1]);
    }
  });

  it('an outage is tried again later; a photo that cannot be read is given up after 3 times', async () => {
    const { service, t, photo, asked, drive } = setup({ away: new ReaderAgain('x'), bad: { payload: null, error: 'mờ', tokensIn: 1, tokensOut: 1 } });
    photo('hoa_don', 'away');
    photo('hoa_don', 'bad');
    photo('hoa_don', 'gone');
    for (let i = 0; i < 5; i++) await service.start();
    expect([asked.filter((a) => a === 'away').length, asked.filter((a) => a === 'bad').length]).toEqual([10, 3]); // each time once more
    expect(service.state().problem).toBe('x'); // said, also for one photo
    expect(t.read.filter((r) => r.error === 'Ảnh không còn trên Drive.')).toHaveLength(3);
    expect(await service.status()).toMatchObject({ read: 0, failed: 2 });
    drive.download = async () => Promise.reject(new DriveError('mất mạng'));
    await service.start();
    expect(t.read).toHaveLength(6);
  });

  it('a page typed by hand: its photo is not read, a later hóa đơn is joined, and another photo of the same page only waits', async () => {
    const { service, t, photo, asked } = setup({ p: ok(PAGE), b: ok(BILL) });
    photo('so_thu', 'p'); // the same paper, sent before the typed one
    const mine = photo('so_thu', 'typed');
    // The second line is not typed yet; a wrong one was taken away again.
    const at = { pageId: 500, isBill: false, reasons: [], bike: null, work: null, reviewed: true };
    t.page.push({ id: 500, photoId: mine.id, branchId: 1, byHand: true, date: new Date(DAY) });
    t.line.push({ id: 501, rowNo: 1, plate: '10002', phone: '0900000002', cash: null, transfer: 1_400_000, status: 'removed', ...at }, { id: 502, rowNo: 2, plate: '10002', phone: '0900000002', cash: null, transfer: 1_400_000, status: 'confirmed', ...at });
    const typed = structuredClone(t.line);
    photo('hoa_don', 'b');
    await service.start();
    expect([...asked].sort()).toEqual(['b', 'p', 'p']);
    expect(t.line.slice(0, 2)).toEqual(typed);
    expect(t.bill).toMatchObject([{ lineId: 502, status: 'confirmed' }]);
    expect(lines(t).slice(2)).toEqual([[1, 'draft', 'new_line'], [2, 'removed', 'already']]);
    expect(await service.status()).toMatchObject({ read: 3, failed: 0 });
  });

  it('the same page again: left out by itself, nobody is asked; it comes back to wait when the first one is taken away', async () => {
    const { service, t, photo } = setup({ p: ok({ ...PAGE, lines: [small, { ...big, is_bill: false }] }), again: ok({ ...PAGE, lines: [small, { ...big, is_bill: false }] }), next: ok({ ...PAGE, date: null, lines: [{ ...small, plate: '55555', phone: '0900000005' }] }) });
    photo('so_thu', 'p');
    await service.start();
    photo('so_thu', 'again');
    await service.start();
    expect(lines(t)).toEqual([[1, 'confirmed', ''], [2, 'confirmed', ''], [1, 'removed', 'already'], [2, 'removed', 'already']]);
    expect([t.customer.length, t.line[2].customerId, t.line[2].confirmedAt]).toEqual([2, undefined, undefined]);
    Object.assign(t.line[0], { status: 'removed', reviewed: true }); // by a person
    photo('so_thu', 'next');
    await service.start();
    expect(lines(t).slice(0, 4)).toEqual([[1, 'removed', ''], [2, 'confirmed', ''], [1, 'draft', 'new_line'], [2, 'removed', 'already']]);
  });

  it('an answer that comes in while the page is being typed is not used', async () => {
    const { service, t, photo } = setup({ p: ok(PAGE), other: ok({ ...PAGE, date: '2020-01-01' }) });
    const p = photo('so_thu', 'p');
    t.page.push({ id: 500, photoId: p.id, branchId: 1, byHand: true, date: null });
    for (let i = 0; i < 2; i++) t.read.push({ id: 600 + i, photoId: p.id, kind: 'so_thu', payload: PAGE, error: null, tokensIn: 0, tokensOut: 0 });
    photo('so_thu', 'other'); // makes the branch be worked out again
    await service.start();
    expect(t.line.filter((l) => l.pageId === 500)).toEqual([]);
    expect(t.line.length).toBeGreaterThan(0);
  });

  it('Drive away: photos uploaded by hand are read all the same, and the page says why the others wait', async () => {
    const { service, t, photo, asked, drive } = setup({ 'sort:mine': sorted('so_thu', true, false), mine: ok(PAGE) });
    drive.download = vi.fn(async () => Promise.reject(new DriveError('Không kết nối được với Google Drive.')));
    for (let i = 0; i < 40; i++) photo(null, `d${i}`); // older, so they come first
    Object.assign(photo(null, null as unknown as string), { file: { data: Buffer.from('mine') } });
    await service.start();
    expect(asked).toEqual(['sort:mine', 'mine', 'mine']);
    expect(t.page).toHaveLength(1);
    expect(service.state().problem).toBe('Không kết nối được với Google Drive.');
    expect(vi.mocked(drive.download).mock.calls.length).toBeLessThan(20); // two tries, and neither goes on asking for all 40
  });

  it('a page whose second reading fails goes on with one, as Drafts', async () => {
    let n = 0;
    const { service, t, photo } = setup({ get p() { return n++ === 0 ? ok(PAGE) : { payload: null, error: 'mờ', tokensIn: 0, tokensOut: 0 }; } } as Record<string, Reading>);
    photo('so_thu', 'p');
    for (let i = 0; i < 4; i++) await service.start();
    expect(lines(t)).toEqual([[1, 'draft', 'readings_differ'], [2, 'draft', 'no_bill']]);
  });

  it('one mixed folder: each photo is sorted once, then read as the paper it is', async () => {
    const { service, t, photo, asked } = setup({ 'sort:p': sorted('so_thu', true, false), 'sort:b': sorted('hoa_don', false, true), p: ok(PAGE), b: ok(BILL) });
    photo(null, 'p');
    photo(null, 'b');
    await service.start();
    expect([...asked].sort()).toEqual(['b', 'p', 'p', 'sort:b', 'sort:p']);
    expect(t.photo.map((p) => p.kind)).toEqual(['so_thu', 'hoa_don']);
    expect(lines(t)).toEqual([[1, 'confirmed', ''], [2, 'confirmed', '']]);
    expect(t.read.map((r) => `${r.kind} ${r.model}`).sort()).toEqual([`hoa_don ${MODEL}`, `null ${SORT_MODEL}`, `null ${SORT_MODEL}`, `so_thu ${MODEL}`, `so_thu ${MODEL}`]);
    expect(await service.status()).toMatchObject({ photos: 2, read: 2, unsure: [] });
  });

  it('not surely one of the two papers: not read, a person is asked, and then it is read as they said', async () => {
    const { service, t, photo, asked } = setup({ 'sort:p': sorted('so_thu', false, false), 'sort:cat': sorted('other', false, false), p: ok(PAGE) });
    photo(null, 'p');
    photo(null, 'cat');
    for (let i = 0; i < 3; i++) await service.start();
    expect(asked.sort()).toEqual(['sort:cat', 'sort:p']);
    expect((await service.status()) as Row).toMatchObject({ read: 0, failed: 0, unsure: [{ id: 1, branch: 'CN01' }, { id: 2 }] });
    t.photo[0].kind = 'so_thu';
    t.photo[1].skipped = true;
    await service.start();
    expect([asked.filter((a) => a === 'p').length, t.line.length]).toEqual([2, 2]);
    expect(await service.status()).toMatchObject({ photos: 1, read: 1, unsure: [] });
  });

  it('a photo whose type was changed is read again as the other paper, and its old reading is not used', async () => {
    const { service, t, photo, asked } = setup({ x: ok(BILL) });
    photo('hoa_don', 'x');
    t.read.push({ id: 500, photoId: 1, kind: 'so_thu', ...ok(PAGE) }, { id: 501, photoId: 1, kind: 'so_thu', ...ok(PAGE) });
    await service.start();
    expect([asked, t.page.length, t.bill.length]).toEqual([['x'], 0, 1]);
    expect(t.bill[0].serial).toBe('001');
  });

  it('the limit also stops sorting, and a photo added while it runs is not forgotten', async () => {
    vi.stubEnv('PHOTO_READ_LIMIT_USD', '0.00001');
    const a = setup(Object.fromEntries('abcdefghij'.split('').map((k) => [`sort:${k}`, sorted('hoa_don', false, true)])));
    for (const k of 'abcdefghij') a.photo(null, k);
    await a.service.start();
    expect(a.asked.length).toBeLessThan(10);
    expect(a.asked.every((x) => x.startsWith('sort:'))).toBe(true);
    vi.unstubAllEnvs();
    const b = setup({ one: ok(BILL), two: ok(BILL) });
    b.photo('hoa_don', 'one');
    const run = b.service.start();
    await new Promise((r) => setTimeout(r, 0));
    b.photo('hoa_don', 'two');
    await Promise.all([run, b.service.start()]);
    expect(b.asked).toEqual(['one', 'two']);
  });

  it('the type is only believed when the printed words agree', () => {
    const kind = (...a: Parameters<typeof sorted>) => sortedKind(sorted(...a).payload);
    expect([kind('so_thu', true, false), kind('hoa_don', false, true)]).toEqual(['so_thu', 'hoa_don']);
    expect([kind('so_thu', false, false), kind('so_thu', true, true), kind('hoa_don', false, false), kind('hoa_don', true, true), kind('other', true, false), sortedKind(null), sortedKind({})]).toEqual(Array(7).fill(null));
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
    await new Reader().sort('image/jpeg', IMG);
    const sort = JSON.parse(calls[1].init.body as string) as Row;
    expect([sort.store, sort.model, sort.input[0].content[1].detail]).toEqual([false, SORT_MODEL, 'low']);
    expect(costUsd(SORT_MODEL, 1e6, 1e6)).toBeCloseTo(0.6);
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
