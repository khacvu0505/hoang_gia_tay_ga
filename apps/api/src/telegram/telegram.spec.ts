// Photos from Telegram groups with a pretend Telegram and a small fake database. Nothing leaves this machine.
import { ConflictException } from '@nestjs/common';
import type { ReadingService } from '../photos/reading.service.js';
import type { PhotoUploadService } from '../photos/upload.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { TelegramListener } from './telegram.listener.js';
import { answerText, LOST, NO_BRANCH, TelegramService } from './telegram.service.js';
import { readUpdate, TelegramBot, TelegramError } from './telegram.js';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const TOKEN = '123:SECRET';
const NOW = Date.parse('2026-12-29T18:00:00+07:00');
const chat = (id = -100, title = 'CN1') => ({ id, title, type: 'group' });
let n = 0;
const photo = (messageId: number, o: Row = {}) => ({ update_id: ++n, message: { message_id: messageId, date: NOW / 1000 - 60, chat: chat(), photo: [{ file_id: 'small' }, { file_id: `f${messageId}` }], ...o } });

/** `telegram`: what a file id answers instead of a picture. */
function setup(o: { branchId?: number | null; telegram?: Record<string, (() => Response) | undefined>; add?: (name: string) => unknown; member?: (chatId: string) => Response } = {}) {
  const groups: Row[] = o.branchId === undefined ? [{ id: 1, chatId: '-100', title: 'CN1', branchId: 7 }] : [{ id: 1, chatId: '-100', title: 'CN1', branchId: o.branchId }];
  const photos: Row[] = [];
  const sent: [string, string][] = [];
  const asked: string[] = [];
  const news: unknown[][] = [];
  const groupOf = (p: Row) => groups.find((g) => g.id === p.groupId)!;
  const db = {
    $transaction: (all: Promise<unknown>[]) => Promise.all(all),
    telegramGroup: {
      upsert: async ({ where, create, update }: Row) => {
        const g = groups.find((x) => x.chatId === where.chatId);
        if (g) return Object.assign(g, update);
        groups.push({ id: groups.length + 1, branchId: null, bot: 'ok', ...create });
        return groups.at(-1);
      },
      findMany: async ({ where }: Row) => groups.filter((g) => !where || where.chatId.in.includes(g.chatId)),
      updateMany: async ({ where, data }: Row) => ({ count: groups.filter((g) => g.id === where.id && !g.toldAt).map((g) => Object.assign(g, data)).length }),
      deleteMany: async ({ where }: Row) => groups.splice(0, groups.length, ...groups.filter((g) => g.chatId !== where.chatId || g.branchId !== null)),
      update: async ({ where, data }: Row) => Object.assign(groups.find((g) => g.id === where.id)!, data),
    },
    telegramPhoto: {
      createMany: async ({ data }: Row) => {
        const fresh = data.filter((d: Row) => !photos.some((p) => p.chatId === d.chatId && p.messageId === d.messageId));
        for (const d of fresh) photos.push({ id: photos.length + 1, tries: 0, retryAt: new Date(0), createdAt: new Date(NOW - 10_000), error: null, doneAt: null, answeredAt: null, photoId: null, ...d });
        return { count: fresh.length };
      },
      findMany: async ({ where, take }: Row) => photos.filter((p) => (where.doneAt === null ? !p.doneAt && p.retryAt <= where.retryAt.lte && groupOf(p).branchId !== null : p.doneAt && !p.answeredAt)).slice(0, take).map((p) => ({ ...p, group: groupOf(p) })),
      update: async ({ where, data }: Row) => Object.assign(photos.find((p) => p.id === where.id)!, data),
      updateMany: async ({ where, data }: Row) => ({ count: photos.filter((p) => where.id.in.includes(p.id) && !p.answeredAt).map((p) => Object.assign(p, data)).length }),
      count: async ({ where }: Row) => photos.filter((p) => p.groupId === where.groupId && p.createdAt > where.createdAt.gt).length,
    },
  };
  const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
  vi.stubEnv('TELEGRAM_BOT_TOKEN', TOKEN);
  vi.stubGlobal('fetch', async (url: string, init?: { body?: string }) => {
    expect(url.startsWith('https://api.telegram.org/')).toBe(true);
    if (url.includes('/file/')) return new Response(`picture ${url.split('/').at(-1)}`);
    const body = JSON.parse(init!.body!) as Row;
    const method = url.split('/').at(-1)!;
    asked.push(method);
    if (method === 'getMe') return json({ ok: true, result: { id: 123, username: 'thu_bot' } });
    if (method === 'getChatMember') return o.member?.(body.chat_id) ?? json({ ok: true, result: { status: 'administrator' } });
    if (method === 'getUpdates') return json({ ok: true, result: news.shift() ?? [] });
    if (method === 'sendMessage') return (sent.push([body.chat_id, body.text]), json({ ok: true, result: {} }));
    return o.telegram?.[body.file_id]?.() ?? json({ ok: true, result: { file_path: `photos/${body.file_id}` } });
  });
  let id = 100;
  const add = vi.fn(async (_branch: number, name: string, _bytes: Buffer, _user: null, _at: Date) => (o.add?.(name) as { id: number; added: boolean }) ?? { id: ++id, added: true });
  const sort = vi.fn(async (_branch: number) => {});
  const problem = vi.fn();
  const bot = new TelegramBot();
  const service = new TelegramService(db as unknown as PrismaService, bot, { add } as unknown as PhotoUploadService, { sort } as unknown as ReadingService, { problem } as never);
  return { service, bot, groups, photos, sent, asked, news, add, sort, problem, json, db };
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('what an update says', () => {
  it('the largest size of a photo, or a picture sent as a file, with the time it was sent', () => {
    expect(readUpdate(photo(5))).toMatchObject({ group: { chatId: '-100', title: 'CN1' }, photo: { messageId: 5, fileId: 'f5', sentAt: new Date(NOW - 60_000) } });
    expect(readUpdate(photo(5, { photo: undefined, document: { file_id: 'd', mime_type: 'image/png' } }))!.photo!.fileId).toBe('d');
  });
  it('anything else is not a photo; a private chat is not even a group', () => {
    for (const o of [{ photo: undefined, text: 'chào' }, { photo: undefined, document: { file_id: 'd', mime_type: 'application/pdf' } }, { photo: [] }]) expect(readUpdate(photo(5, o))).toMatchObject({ group: { chatId: '-100' }, photo: null });
    expect(readUpdate(photo(5, { chat: { id: 9, type: 'private' } }))).toMatchObject({ group: null, photo: null });
    expect([readUpdate(null), readUpdate({}), readUpdate({ update_id: 3, poll: {} })]).toMatchObject([null, null, { id: 3, group: null }]);
  });
});

describe('receiving', () => {
  it('20 photos at once: all kept for the branch, sorted once, one answer', async () => {
    const t = setup();
    for (let i = 1; i <= 20; i++) expect(await t.service.accept(photo(i))).toBe(true);
    await t.service.tick(NOW);
    expect(t.add).toHaveBeenCalledTimes(20);
    expect(t.add.mock.calls[0]).toEqual([7, 'telegram-1.jpg', Buffer.from('picture f1'), null, new Date(NOW - 60_000)]);
    expect(t.sort.mock.calls).toEqual([[7]]);
    expect(t.sent).toEqual([['-100', 'Đã nhận 20 ảnh.']]);
    await t.service.tick(NOW + 60_000);
    expect([t.add.mock.calls.length, t.sent.length]).toEqual([20, 1]);
  });
  it('the same news twice is one photo', async () => {
    const t = setup();
    expect([await t.service.accept(photo(1)), await t.service.accept(photo(1))]).toEqual([true, false]);
    expect(t.photos).toHaveLength(1);
  });
  it('still sending: the answer waits for the last one', async () => {
    const t = setup();
    await t.service.accept(photo(1));
    t.photos[0].createdAt = new Date(NOW - 1_000);
    await t.service.tick(NOW);
    expect([t.photos[0].photoId, t.sent]).toEqual([101, []]);
    await t.service.tick(NOW + 5_000);
    expect(t.sent).toHaveLength(1);
  });
  it('a group without a branch is noted, and nothing is taken from it', async () => {
    const t = setup({ branchId: null });
    expect(await t.service.accept(photo(1))).toBe(false);
    await t.service.accept(photo(1, { chat: chat(-200, 'Người lạ') }));
    expect([t.photos, t.groups.map((g) => [g.title, g.branchId])]).toEqual([[], [['CN1', null], ['Người lạ', null]]]);
  });
  it('a group without a branch is told once, not for each photo, and words alone are no reason', async () => {
    const t = setup({ branchId: null });
    await t.service.accept(photo(1, { photo: undefined, text: 'chào' }));
    expect(t.groups[0].toldAt).toBeUndefined();
    for (const i of [2, 3, 4]) await t.service.accept(photo(i));
    await vi.waitFor(() => expect(t.sent).toEqual([['-100', NO_BRANCH]]));
  });
  it('the bot is removed, comes back, loses its rights: noted', async () => {
    const t = setup();
    const seen = [];
    for (const m of [{ status: 'kicked' }, { status: 'administrator' }, { status: 'member' }, { status: 'restricted', is_member: false }, {}]) {
      expect(await t.service.accept({ update_id: ++n, my_chat_member: { chat: chat(), new_chat_member: m } })).toBe(false);
      seen.push(t.groups[0].bot);
    }
    expect(seen).toEqual(['out', 'ok', 'member', 'out', 'out']);
    await t.service.accept(photo(1));
    expect(t.groups[0]).toMatchObject({ bot: 'out', branchId: 7 }); // a photo says nothing about the rights
  });
  it('a group that gets a new id keeps its branch, and message 1 of the new one is another photo', async () => {
    const t = setup();
    await t.service.accept(photo(1));
    await t.service.accept(photo(1, { chat: chat(-100999) })); // the new one was seen first
    await t.service.accept(photo(2, { photo: undefined, migrate_to_chat_id: -100999 }));
    await t.service.accept(photo(1, { chat: chat(-100999) }));
    expect(t.groups).toMatchObject([{ id: 1, chatId: '-100999', branchId: 7 }]);
    expect(t.photos.map((p) => p.chatId)).toEqual(['-100', '-100999']);
    // Somebody linked the new one by hand: left as it is, and the news is not stuck.
    t.groups.push({ id: 9, chatId: '-5', title: 'x', branchId: 8 });
    await t.service.accept(photo(3, { chat: chat(-100999), photo: undefined, migrate_to_chat_id: -5 }));
    expect(t.groups).toHaveLength(2);
  });
});

describe('when something goes wrong', () => {
  it('Telegram is away: tried again later, further and further apart, and nothing is said before it worked', async () => {
    let away = true;
    const down = () => {
      if (away) throw new Error(`connect https://api.telegram.org/bot${TOKEN}`);
      return undefined as unknown as Response;
    };
    const t = setup({ telegram: { f1: down } });
    await t.service.accept(photo(1));
    await t.service.tick(NOW);
    await t.service.tick(NOW + 29_000);
    expect(t.photos[0]).toMatchObject({ tries: 1, retryAt: new Date(NOW + 30_000), error: 'Không kết nối được với Telegram.', doneAt: null });
    await t.service.tick(NOW + 30_000);
    expect(t.photos[0].retryAt).toEqual(new Date(NOW + 90_000));
    expect(t.sent).toEqual([]);
    away = false;
    await t.service.tick(NOW + 90_000);
    expect([t.photos[0].photoId, t.sent[0][1]]).toEqual([101, 'Đã nhận 1 ảnh.']);
  });
  it('asked to wait: waits as long as Telegram says', async () => {
    const t = setup({ telegram: { f1: () => new Response(JSON.stringify({ ok: false, error_code: 429, parameters: { retry_after: 300 } }), { status: 429 }) } });
    await t.service.accept(photo(1));
    await t.service.tick(NOW);
    expect(t.photos[0].retryAt).toEqual(new Date(NOW + 300_000));
  });
  it('a photo Telegram refuses 5 times, or cannot be had for 2 days, is given up aloud', async () => {
    const no = (code: number) => () => new Response(JSON.stringify({ ok: false, error_code: code }), { status: code });
    const t = setup({ telegram: { f1: no(400), f2: no(500) } });
    await t.service.accept(photo(1));
    await t.service.accept(photo(2));
    for (let i = 0, now = NOW; i < 5; i++, now += 3_600_000) await t.service.tick(now);
    expect(t.photos.map((p) => [Boolean(p.doneAt), p.photoId])).toEqual([[true, null], [false, null]]);
    expect(t.sent.map((s) => s[1])).toEqual([`1 ảnh không nhận được: ${LOST}.`]);
    await t.service.tick(NOW + 49 * 3_600_000);
    expect(t.photos[1].doneAt).not.toBeNull();
    expect(t.problem).toHaveBeenCalledTimes(2);
  });
  it('a photo another branch sent already is not taken, and the group is told why', async () => {
    const t = setup({ add: (name) => { if (name === 'telegram-2.jpg') throw new ConflictException('Ảnh này đã gửi cho chi nhánh khác.'); } });
    for (const i of [1, 2, 3]) await t.service.accept(photo(i));
    await t.service.tick(NOW);
    expect(t.sent[0][1]).toBe('Đã nhận 2 ảnh.\n1 ảnh không nhận được: Ảnh này đã gửi cho chi nhánh khác.');
  });
  it('the database fails while saving: the photo stays waiting', async () => {
    const t = setup({ add: () => { throw new Error('db'); } });
    await t.service.accept(photo(1));
    await t.service.tick(NOW);
    expect(t.photos[0]).toMatchObject({ doneAt: null, tries: 1, error: 'Hệ thống gặp lỗi' });
  });
  it('the token is in no message', async () => {
    const t = setup({ telegram: { f1: () => { throw new Error(`https://api.telegram.org/bot${TOKEN}`); } } });
    await expect(t.bot.file('f1')).rejects.toThrow(/^Không kết nối được với Telegram\.$/);
    expect(answerText([{ photoId: null, error: null }])).toBe(`1 ảnh không nhận được: ${LOST}.`);
  });
});

describe('how the bot stands, asked now and then', () => {
  const no = (code: number) => new Response(JSON.stringify({ ok: false, error_code: code }), { status: code });
  it('a change missed while the app was off is found; an unclear answer changes nothing', async () => {
    const t = setup({ member: (id) => (id === '-1' ? no(403) : id === '-2' ? no(400) : new Response(JSON.stringify({ ok: true, result: { status: 'member' } }))) });
    t.groups.splice(0, 1, ...['-1', '-2', '-3'].map((chatId, i) => ({ id: i + 1, chatId, title: chatId, branchId: i, bot: 'ok' })));
    await t.service.check();
    expect(t.groups.map((g) => g.bot)).toEqual(['out', 'ok', 'member']);
    expect(t.bot.username).toBe('thu_bot');
  });
  it('Telegram is away: nobody is called removed, and the others are not tried', async () => {
    const t = setup({ member: () => { throw new Error('away'); } });
    t.groups.push({ id: 2, chatId: '-2', title: 'x', branchId: 8, bot: 'ok' });
    await t.service.check();
    expect([t.groups.map((g) => g.bot), t.asked.filter((m) => m === 'getChatMember').length]).toEqual([[undefined, 'ok'], 1]);
  });
});

describe('listening', () => {
  it('a short break is not told, a long one is, until it works again', async () => {
    let now = NOW;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const seen: (string | null)[] = [];
    let round = 0;
    const updates = vi.fn(async () => {
      seen.push(listener.trouble());
      if (++round === 5) listener.onApplicationShutdown();
      if (round < 4) throw new TelegramError('Không kết nối được với Telegram.');
      return [];
    });
    const listener = new TelegramListener({ configured: true, updates } as unknown as TelegramBot, {} as TelegramService);
    vi.spyOn((listener as unknown as { log: { error: () => void } }).log, 'error').mockImplementation(() => {});
    listener.pause = async () => void (now += 6 * 60_000);
    await listener.listen();
    expect(seen).toEqual([null, null, 'Không kết nối được với Telegram.', 'Không kết nối được với Telegram.', null]);
    vi.restoreAllMocks();
  });
  it('news is settled only after it was written down', async () => {
    const t = setup();
    const offsets: number[] = [];
    const batch = [photo(1), photo(2)];
    const accept = vi.fn(async (u: unknown) => {
      if (u === batch[1] && accept.mock.calls.length === 2) throw new Error('db');
      return false;
    });
    const updates = vi.fn(async (offset: number) => {
      offsets.push(offset);
      if (offsets.length === 3) listener.onApplicationShutdown();
      return offsets.length === 1 ? batch : offsets.length === 2 ? [batch[1]] : [];
    });
    const listener = new TelegramListener({ configured: true, updates } as unknown as TelegramBot, { accept } as unknown as TelegramService, { problem: t.problem } as never);
    listener.pause = async () => {};
    await listener.listen();
    expect(offsets).toEqual([0, batch[1].update_id, batch[1].update_id + 1]);
    expect(accept).toHaveBeenCalledTimes(3);
  });
  it('asked again while busy: once more, not at the same time', async () => {
    let end = () => {};
    const tick = vi.fn(() => new Promise<void>((done) => (end = done)));
    const listener = new TelegramListener({} as TelegramBot, { tick } as unknown as TelegramService);
    const first = listener.work();
    void listener.work();
    void listener.work();
    expect(tick).toHaveBeenCalledTimes(1);
    end();
    await vi.waitFor(() => expect(tick).toHaveBeenCalledTimes(2));
    end();
    await first;
    expect(tick).toHaveBeenCalledTimes(2);
  });
  it('without a token nothing is asked', () => {
    const updates = vi.fn();
    new TelegramListener({ configured: false, updates } as unknown as TelegramBot, {} as TelegramService).start();
    expect(updates).not.toHaveBeenCalled();
  });
});
