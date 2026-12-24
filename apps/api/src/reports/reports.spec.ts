// Settings, codes and sending with a fake database and a fake Zalo. Nothing leaves this machine.
import type { DashboardService } from '../dashboard/dashboard.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ZaloWebhookController } from './reports.controller.js';
import type { SalesService } from '../sales/sales.service.js';
import { ReportsService } from './reports.service.js';
import { dueTimes, parseSettings, vnDay } from './schedule.js';
import { readMessage, ZaloBot } from './zalo.js';

const at = (s: string) => Date.parse(`2026-12-22T${s}:00+07:00`);
const EARLIER = at('00:00') - 86_400_000;

describe('schedule', () => {
  it('due from the planned minute until an hour later', () => {
    const due = (now: string) => dueTimes(['08:30', '18:00'], at(now), EARLIER);
    expect([due('08:29'), due('08:30'), due('09:29'), due('09:30'), due('18:05')]).toEqual([[], ['08:30'], ['08:30'], [], ['18:00']]);
  });
  it('setting an hour that has just passed does not send at once', () => {
    expect(dueTimes(['08:30'], at('08:45'), at('08:40'))).toEqual([]);
  });
  it('the day is the Vietnam day', () => expect(vnDay(Date.parse('2026-12-21T18:00:00Z'))).toBe('2026-12-22'));
  it('1 to 3 different hours, sorted', () => {
    expect(parseSettings({ enabled: true, times: ['18:00', '08:30', '18:00'] })).toEqual({ enabled: true, times: ['08:30', '18:00'] });
    for (const times of [[], ['8:30'], ['24:00'], ['01:00', '02:00', '03:00', '04:00'], 'x', [5]]) expect(() => parseSettings({ enabled: true, times })).toThrow();
    expect(() => parseSettings({ times: ['08:30'] })).toThrow();
  });
});

type Log = { id: number; day: Date; time: string | null; sent: number; total: number; note: string | null; textHash: string | null };
function setup(o: { enabled?: boolean; people?: string[]; fail?: Record<string, string>; configured?: boolean } = {}) {
  const logs: Log[] = [];
  const people = (o.people ?? ['An', 'Bình']).map((name, i) => ({ id: i + 1, name, address: `chat-${name}` }));
  const sent: [string, string][] = [];
  const asked: string[] = [];
  const data = { today: true, late: 1, money: 100e6 };
  const prisma = {
    reportSetting: { findUnique: async () => ({ enabled: o.enabled ?? true, times: ['08:30', '18:00'], updatedAt: new Date(EARLIER) }) },
    reportReceiver: {
      findMany: async () => people,
      upsert: async ({ create }: { create: { name: string; address: string } }) => void people.push({ id: people.length + 1, ...create }),
    },
    reportLog: {
      create: async ({ data: d }: { data: Partial<Log> }) => {
        if (d.time && logs.some((l) => l.time === d.time && l.day.getTime() === d.day!.getTime())) throw new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' });
        const row = { id: logs.length + 1, sent: 0, total: 0, note: null, textHash: null, ...d } as Log;
        logs.push(row);
        return row;
      },
      update: async ({ where, data: d }: { where: { id: number }; data: Partial<Log> }) => Object.assign(logs.find((l) => l.id === where.id)!, d),
      findFirst: async () => logs.filter((l) => l.time !== null && l.sent > 0).at(-1) ?? null,
    },
  };
  const dash = {
    meta: async () => ({ firstDate: '2026-12-07', lastDate: '2026-12-20' }),
    branches: async () => [{ id: 1, code: 'CN01', name: 'Nồi Tay Ga · 1 Lê Lợi' }, { id: 2, code: 'CN02', name: 'Nồi Tay Ga · 2 Lê Lợi' }],
    days: async (from: string) => (asked.push(from), data.today ? [{ staffTotal: 152, present: 146, late: data.late, absent: 1 }] : []),
    branchDay: async () => (data.today ? [{ name: 'Nồi Tay Ga · 1 Lê Lợi', staffTotal: 9, sourceStatus: 'received' }, { name: 'Nồi Tay Ga · 2 Lê Lợi', staffTotal: 4, sourceStatus: 'missing' }, { name: 'Trống', staffTotal: 0, sourceStatus: 'missing' }] : []),
    people: async () =>
      data.today
        ? [...Array.from({ length: data.late }, (_, i) => ({ name: `Trễ ${i + 1}`, branchCode: 'CN01', status: 'late', firstIn: '07:50', lateMin: 20 })), { name: 'Long', branchCode: 'CN01', status: 'absent', firstIn: null, lateMin: 0 }, { name: 'Đúng Giờ', branchCode: 'CN01', status: 'on_time', firstIn: '07:10', lateMin: 0 }]
        : [],
  };
  const sales = {
    days: async () => ({ lastDate: '2026-12-21', days: [{ date: '2026-12-21', code: 'CN01', visits: 3, waiting: 0, drafts: 0 }, { date: '2026-12-21', code: 'CN02', visits: 0, waiting: 0, drafts: 2 }], earlier: [], waiting: { lines: 0, money: 0 } }),
    compare: async () => ['days7', 'month'].map((key) => ({ key, from: '2026-12-01', to: '2026-12-21', beforeFrom: '2026-11-01', beforeTo: '2026-11-21', bars: [], branches: [{ code: 'CN01', total: key === 'month' ? data.money : 1, days: 21, now: data.money, before: 80e6, matched: 21, bars: [] }] })),
  };
  const zalo = {
    configured: o.configured ?? true,
    status: async () => ({ ready: true, botName: 'Bot Hoàng Gia', problem: null }),
    send: async (chat: string, text: string) => (o.fail?.[chat] ? o.fail[chat] : (sent.push([chat, text]), null)),
    nextMessage: async () => null,
  };
  const service = new ReportsService(prisma as unknown as PrismaService, dash as unknown as DashboardService, sales as unknown as SalesService, zalo as unknown as ZaloBot);
  return { service, logs, sent, people, data, asked };
}

describe('sending', () => {
  it('once per planned time, however often the clock is looked at', async () => {
    const { service, sent, logs } = setup();
    for (const t of ['08:29', '08:30', '08:31', '09:00']) await service.tick(at(t));
    expect(sent.map(([c]) => c)).toEqual(['chat-An', 'chat-Bình']);
    expect(sent[0][1]).toContain('Có mặt 146/152');
    expect(logs).toMatchObject([{ time: '08:30', sent: 2, total: 2, note: undefined }].map(({ note: _n, ...l }) => l));
  });
  it('the second time of the day: only when the numbers changed', async () => {
    const { service, sent, logs, data } = setup({ people: ['An'] });
    await service.tick(at('08:30'));
    await service.tick(at('18:00'));
    expect(sent).toHaveLength(1);
    expect(logs[1]).toMatchObject({ time: '18:00', sent: 0, note: 'Số liệu chưa có gì mới so với lần gửi trước' });
    data.late = 2;
    await service.tick(at('08:30') + 86_400_000);
    expect(sent).toHaveLength(2);
  });
  it('is about today in Vietnam, with the month next to the one before', async () => {
    const { service, asked } = setup();
    const { text } = (await service.compose(at('06:30')))!; // still the 21st in UTC
    expect(asked).toEqual(['2026-12-22']);
    expect(text).toBe(`[Hoàng Gia] Sáng 22/12
Có mặt 146/152 · Trễ 1 · Vắng 1

ĐI TRỄ (1)
• Trễ 1 (CN 1 Lê Lợi): vào 07:50, trễ 20 phút

VẮNG, CHƯA CHẤM CÔNG (1)
• Long (CN 1 Lê Lợi)

CHI NHÁNH CHƯA GỬI CHẤM CÔNG (1)
• 2 Lê Lợi

KINH DOANH 01–21/12
Thu 100 tr
Tăng 25,0% so với 01–21/11 (80 tr)
1 chi nhánh chờ duyệt sổ thu ngày 21/12: 2 Lê Lợi`);
    expect((await service.compose(at('11:59')))!.text).toContain('Sáng 22/12');
    expect((await service.compose(at('12:00')))!.text).toContain('Ngày 22/12');
  });
  it('days without punches: said once, then quiet until there is something new', async () => {
    const { service, sent, data } = setup({ people: ['An'] });
    const day = (n: number) => at('08:30') + n * 86_400_000;
    data.today = false;
    await service.tick(day(0));
    await service.tick(day(1));
    expect(sent).toHaveLength(1);
    expect(sent[0][1]).toContain('Chưa có chấm công hôm nay.');
    data.money = 110e6;
    await service.tick(day(2));
    expect(sent).toHaveLength(2);
  });
  it('the same numbers on another day are news', async () => {
    const { service, sent } = setup({ people: ['An'] });
    await service.tick(at('08:30'));
    await service.tick(at('08:30') + 86_400_000);
    expect(sent).toHaveLength(2);
  });
  it('one person fails: the others get it and the reason is kept', async () => {
    const { service, sent, logs } = setup({ fail: { 'chat-An': 'không kết nối được với Zalo' } });
    await service.tick(at('08:30'));
    expect(sent).toHaveLength(1);
    expect(logs[0]).toMatchObject({ sent: 1, total: 2, note: 'An: không kết nối được với Zalo' });
  });
  it('switched off, no bot, nobody on the list: nothing goes out', async () => {
    const off = setup({ enabled: false });
    await off.service.tick(at('08:30'));
    expect([off.sent, off.logs]).toEqual([[], []]);
    const noBot = setup({ configured: false });
    await noBot.service.tick(at('08:30'));
    expect(noBot.logs[0].note).toBe('Zalo chưa được nối');
    const nobody = setup({ people: [] });
    await nobody.service.tick(at('08:30'));
    expect(nobody.logs[0].note).toBe('Chưa có người nhận');
  });
  it('Gửi thử sends every time and does not use up the planned one', async () => {
    const { service, sent } = setup({ people: ['An'] });
    await service.test(at('08:00'));
    await service.test(at('08:01'));
    await service.tick(at('08:30'));
    expect(sent).toHaveLength(3);
  });
});

describe('adding a receiver', () => {
  const msg = (text: string) => ({ chatId: 'chat-Chi', name: 'Chi', text });
  beforeEach(() => {
    process.env.ZALO_WEBHOOK_SECRET = 'secret-123';
  }); // no asking Zalo in the background
  afterEach(() => {
    delete process.env.ZALO_WEBHOOK_SECRET;
  });

  it('the right code works once', async () => {
    const { service, people } = setup({ people: [] });
    const { code } = await service.newCode();
    expect(code).toMatch(/^\d{6}$/);
    expect(await service.onMessage(msg('xin chào'))).toBe(false);
    expect(await service.onMessage(msg(` ${code.slice(0, 3)} ${code.slice(3)} `))).toBe(true);
    expect(await service.onMessage({ ...msg(code), chatId: 'other' })).toBe(false);
    expect(people.map((p) => p.name)).toEqual(['Chi']);
  });
  it('an old code, or after 20 wrong guesses: no', async () => {
    const { service, people } = setup({ people: [] });
    const { code } = await service.newCode();
    expect(await service.onMessage(msg(code), Date.now() + 11 * 60_000)).toBe(false);
    const wrong = code === '000000' ? '000001' : '000000';
    for (let i = 0; i < 20; i++) await service.onMessage(msg(wrong));
    expect(await service.onMessage(msg(code))).toBe(false);
    expect(people).toEqual([]);
  });
  it('the webhook needs the secret', async () => {
    const seen: unknown[] = [];
    const hook = new ZaloWebhookController({ onMessage: async (m: unknown) => (seen.push(m), true) } as unknown as ReportsService);
    const body = { event_name: 'message.text.received', message: { from: { id: '9', display_name: 'Ted' }, chat: { id: '9', chat_type: 'PRIVATE' }, text: '123456' } };
    for (const bad of [undefined, '', 'secret-124']) await expect(hook.webhook(bad, body)).rejects.toMatchObject({ status: 403 });
    await expect(hook.webhook('secret-123', body)).resolves.toEqual({ ok: true });
    expect(seen).toEqual([{ chatId: '9', name: 'Ted', text: '123456' }]);
    delete process.env.ZALO_WEBHOOK_SECRET;
    await expect(hook.webhook('', body)).rejects.toMatchObject({ status: 404 });
  });
  it('groups and pictures are ignored', () => {
    for (const e of [null, {}, { message: { chat: { id: '1', chat_type: 'GROUP' }, text: '123456' } }, { message: { chat: { id: '1' } } }]) expect(readMessage(e)).toBeNull();
  });
});

describe('ZaloBot', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.ZALO_BOT_TOKEN;
  });
  it('says why in plain words and never shows the token', async () => {
    process.env.ZALO_BOT_TOKEN = 'TOKEN-1';
    const urls: string[] = [];
    const answers = [Response.json({ ok: true, result: {} }), Response.json({ ok: false, error_code: 422 }), Response.json({ ok: false }, { status: 500 })];
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(u);
      const a = answers.shift();
      if (!a) throw new Error(`failed: ${u}`);
      return a;
    });
    const bot = new ZaloBot();
    const seen = [await bot.send('1', 'x'), await bot.send('1', 'x'), await bot.send('1', 'x'), await bot.send('1', 'x')];
    expect(seen).toEqual([null, expect.stringContaining('nhắn cho bot một tin trước'), 'Zalo báo lỗi 500', 'không kết nối được với Zalo']);
    expect(urls[0]).toBe('https://bot-api.zaloplatforms.com/botTOKEN-1/sendMessage');
  });
  it('without a token it calls nobody', async () => {
    vi.stubGlobal('fetch', () => expect.unreachable());
    expect(await new ZaloBot().status()).toEqual({ ready: false, botName: null, problem: null });
    expect(await new ZaloBot().send('1', 'x')).toBe('chưa nối Zalo');
  });
});
