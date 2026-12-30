// The card Nhóm Telegram with a small fake database. Nothing leaves this machine.
import { Prisma } from '../generated/prisma/client.js';
import type { ReadingService } from '../photos/reading.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { parseBranch, TelegramGroups } from './telegram.groups.js';
import type { TelegramBot } from './telegram.js';
import type { TelegramListener } from './telegram.listener.js';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NOW = Date.parse('2026-12-29T18:00:00+07:00');
const at = (s: string) => new Date(`2026-12-${s}:00+07:00`);

function setup(trouble: string | null = null, reading: object = { on: false }) {
  const branches = [1, 2, 3].map((id) => ({ id, code: `CN0${id}`, name: `Nồi Tay Ga · ${id} Đường A` }));
  const groups: Row[] = [
    { id: 1, chatId: '-1', title: 'Nhóm 1', branchId: 1, bot: 'ok' },
    { id: 2, chatId: '-2', title: 'Nhóm 2', branchId: 2, bot: 'out' },
    { id: 3, chatId: '-3', title: 'Mới', branchId: null, bot: 'member', toldAt: at('29T10:00') },
    { id: 4, chatId: '-4', title: 'Đã xóa bot', branchId: null, bot: 'out' },
  ];
  const photos = [[1, '29T00:00'], [1, '29T17:30'], [1, '28T23:59'], [2, '28T20:00']].map(([groupId, s]) => ({ groupId, sentAt: at(s as string) }));
  const db = {
    branch: { findMany: async () => branches, findUnique: async ({ where }: Row) => branches.find((b) => b.id === where.id) ?? null },
    telegramGroup: {
      findMany: async ({ where }: Row) => groups.filter((g) => !where || (g.bot !== 'ok' && g.branchId !== null)).map((g) => ({ id: g.id, title: g.title, branchId: g.branchId, bot: g.bot, ...(where && { branch: branches.find((b) => b.id === g.branchId) }) })),
      findUnique: async ({ where }: Row) => groups.find((g) => g.id === where.id) && { ...groups.find((g) => g.id === where.id) },
      update: async ({ where, data }: Row) => {
        if (data.branchId !== null && groups.some((g) => g.branchId === data.branchId && g.id !== where.id)) throw new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' });
        return Object.assign(groups.find((g) => g.id === where.id)!, data);
      },
    },
    telegramPhoto: {
      groupBy: async ({ where, _count }: Row) =>
        [1, 2].flatMap((groupId) => {
          const mine = photos.filter((p) => p.groupId === groupId && (!where.sentAt || p.sentAt >= where.sentAt.gte));
          return mine.length ? [{ groupId, ...(_count ? { _count: mine.length } : { _max: { sentAt: new Date(Math.max(...mine.map((p) => p.sentAt.getTime()))) } }) }] : [];
        }),
    },
  };
  const send = vi.fn(async (_chat: string, _text: string) => {});
  const service = new TelegramGroups(db as unknown as PrismaService, { configured: true, username: 'thu_bot', send } as unknown as TelegramBot, { trouble: () => trouble } as unknown as TelegramListener, { status: async () => reading } as unknown as ReadingService);
  return { service, groups, send };
}

it('every branch with its group, the photos of today and the newest one; new groups apart', async () => {
  const o = await setup().service.overview(NOW);
  expect(o).toMatchObject({ configured: true, botName: 'thu_bot', problem: null, reading: { on: false } });
  expect(o.branches.map((b) => [b.code, b.group?.title ?? null, b.group?.bot ?? null, b.today, b.lastAt])).toEqual([
    ['CN01', 'Nhóm 1', 'ok', 2, at('29T17:30')],
    ['CN02', 'Nhóm 2', 'out', 0, at('28T20:00')],
    ['CN03', null, null, 0, null],
  ]);
  expect(o.fresh).toEqual([{ id: 3, title: 'Mới', bot: 'member' }]); // not the one the bot was removed from
});

it('how many photos of each branch wait to be read; none when reading is off', async () => {
  const waiting = async (reading?: object) => (await setup(null, reading).service.overview(NOW)).branches.map((b) => b.waiting);
  expect([await waiting(), await waiting({ on: true, waitingBy: { 2: 6 } })]).toEqual([[0, 0, 0], [0, 6, 0]]);
});

describe('linking', () => {
  it('the group is told where it belongs now; the same again says nothing', async () => {
    const t = setup();
    await t.service.link(3, 3);
    await t.service.link(3, 3);
    expect(t.groups[2]).toMatchObject({ branchId: 3, toldAt: null });
    expect(t.send).toHaveBeenCalledExactlyOnceWith('-3', expect.stringContaining('chi nhánh 3 Đường A.'));
  });
  it('taking the branch away is quiet', async () => {
    const t = setup();
    await t.service.link(1, null);
    expect([t.groups[0].branchId, t.send.mock.calls.length]).toEqual([null, 0]);
  });
  it('one group per branch, and only what exists', async () => {
    const t = setup();
    await expect(t.service.link(3, 1)).rejects.toMatchObject({ status: 409, message: 'Chi nhánh này đã có nhóm khác.' });
    await expect(t.service.link(3, 99)).rejects.toMatchObject({ status: 404 });
    await expect(t.service.link(99, 3)).rejects.toMatchObject({ status: 404 });
    expect([parseBranch({ branchId: 3 }), parseBranch({ branchId: null })]).toEqual([3, null]);
    for (const bad of [{}, null, { branchId: '3' }, { branchId: 0 }, { branchId: 1.5 }]) expect(() => parseBranch(bad)).toThrow('Hãy chọn chi nhánh.');
  });
  it('Telegram away: linked all the same', async () => {
    const t = setup();
    t.send.mockRejectedValue(new Error('away'));
    await expect(t.service.link(3, 3)).resolves.toEqual({ id: 3, branchId: 3 });
  });
});

it('the warning: which branches and why; no connection at all comes first', async () => {
  const t = setup();
  expect(await t.service.health()).toEqual({ codes: ['CN02'], why: 'Bot bị xóa khỏi nhóm Telegram.' });
  t.groups[0].bot = 'member';
  expect(await t.service.health()).toMatchObject({ codes: ['CN01', 'CN02'], why: expect.stringContaining('hoặc chưa có quyền') });
  t.groups[0].bot = t.groups[1].bot = 'ok';
  expect(await t.service.health()).toBeNull();
  expect(await setup('Mất mạng.').service.health()).toEqual({ codes: [], why: 'Mất mạng.' });
});
