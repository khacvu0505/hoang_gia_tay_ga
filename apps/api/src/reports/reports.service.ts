import { createHash, randomInt } from 'node:crypto';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DashboardService } from '../dashboard/dashboard.service.js';
import { ErrorsService } from '../errors/errors.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { morningText } from './morning.js';
import { DEFAULTS, dueTimes, vnDay, type Settings } from './schedule.js';
import { ZaloBot, type ZaloMessage } from './zalo.js';

const CODE_MS = 10 * 60_000;
const MAX_WRONG = 20;
export type SendResult = { sent: number; total: number; note: string | null };

@Injectable()
export class ReportsService {
  private readonly log = new Logger('Reports');
  /** The code on the owner's screen. In memory: a restart only means asking for a new one. */
  private code: { value: string; until: number; wrong: number } | null = null;
  private listening = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly dash: DashboardService,
    private readonly errors: ErrorsService,
    private readonly zalo: ZaloBot,
  ) {}

  /** Everything the page shows. Never the chat ids. */
  async overview() {
    const [setting, receivers, last, zalo] = await Promise.all([
      this.prisma.reportSetting.findUnique({ where: { id: 1 }, select: { enabled: true, times: true } }),
      this.prisma.reportReceiver.findMany({ select: { id: true, name: true, channel: true }, orderBy: { id: 'asc' } }),
      this.prisma.reportLog.findFirst({ select: { createdAt: true, time: true, sent: true, total: true, note: true }, orderBy: { id: 'desc' } }),
      this.zalo.status(),
    ]);
    return { ...(setting ?? DEFAULTS), receivers, last, zalo };
  }

  async save(input: Settings): Promise<Settings> {
    await this.prisma.reportSetting.upsert({ where: { id: 1 }, create: { id: 1, ...input }, update: input });
    return input;
  }

  // ---------- receivers ----------

  /** A new code; the one before stops working. */
  async newCode(now = Date.now()) {
    const { ready, botName, problem } = await this.zalo.status();
    if (!ready) throw new BadRequestException(problem ? `Chưa dùng được Zalo: ${problem}.` : 'Zalo chưa được nối. Hãy nhờ kỹ thuật viên.');
    this.code = { value: String(randomInt(1_000_000)).padStart(6, '0'), until: now + CODE_MS, wrong: 0 };
    if (!process.env.ZALO_WEBHOOK_SECRET) void this.listen();
    return { code: this.code.value, botName, minutes: CODE_MS / 60_000 };
  }

  async removeReceiver(id: number) {
    const res = await this.prisma.reportReceiver.deleteMany({ where: { id } });
    if (res.count === 0) throw new NotFoundException('Không tìm thấy người nhận này.');
    return { id };
  }

  /** A message somebody wrote to the bot. Only the right code does something. */
  async onMessage(msg: ZaloMessage, now = Date.now()): Promise<boolean> {
    const typed = msg.text.replace(/\s/g, '');
    if (!this.code || this.code.until < now || !/^\d{6}$/.test(typed)) return false;
    if (typed !== this.code.value) {
      if (++this.code.wrong >= MAX_WRONG) this.code = null; // someone is guessing
      return false;
    }
    this.code = null;
    const key = { channel: 'zalo' as const, address: msg.chatId };
    await this.prisma.reportReceiver.upsert({ where: { channel_address: key }, create: { ...key, name: msg.name }, update: { name: msg.name } });
    await this.zalo.send(msg.chatId, 'Đã nối. Bạn sẽ nhận báo cáo chấm công Hoàng Gia ở đây.');
    return true;
  }

  /** Without a webhook (a local machine): ask Zalo for messages while a code is open. */
  private async listen() {
    if (this.listening) return;
    this.listening = true;
    try {
      while (this.code && this.code.until > Date.now()) {
        const started = Date.now();
        const msg = await this.zalo.nextMessage();
        if (msg) await this.onMessage(msg);
        else if (Date.now() - started < 2_000) await new Promise((r) => setTimeout(r, 2_000)); // an error came back at once: do not hammer Zalo
      }
    } catch (e) {
      this.log.error(`listen: ${(e as Error).message}`);
    } finally {
      this.listening = false;
    }
  }

  // ---------- sending ----------

  /** "Gửi thử": now, to everyone on the list, also when nothing changed. */
  async test(now = Date.now()): Promise<SendResult> {
    const text = await this.text();
    if (text === null) throw new BadRequestException('Chưa có số liệu chấm công để gửi.');
    const res = await this.sendAll(text);
    await this.prisma.reportLog.create({ data: { day: new Date(vnDay(now)), time: null, ...res } });
    return res;
  }

  /** Called every half minute by the timer. */
  async tick(now = Date.now()): Promise<void> {
    const s = await this.prisma.reportSetting.findUnique({ where: { id: 1 } });
    if (!s?.enabled) return;
    for (const time of dueTimes(s.times, now, s.updatedAt.getTime())) await this.sendPlanned(new Date(vnDay(now)), time);
  }

  private async sendPlanned(day: Date, time: string) {
    let id: number;
    try {
      ({ id } = await this.prisma.reportLog.create({ data: { day, time, note: 'Đang gửi' }, select: { id: true } }));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return; // done already, or another server has it
      throw e;
    }
    const finish = (data: Partial<SendResult> & { textHash?: string }) => this.prisma.reportLog.update({ where: { id }, data });
    try {
      const text = await this.text();
      if (text === null) {
        await finish({ note: 'Chưa có số liệu chấm công' });
        return;
      }
      const textHash = createHash('sha256').update(text).digest('hex');
      const before = await this.prisma.reportLog.findFirst({ where: { time: { not: null }, sent: { gt: 0 } }, select: { textHash: true }, orderBy: { id: 'desc' } });
      if (before?.textHash === textHash) {
        await finish({ note: 'Số liệu chưa có gì mới so với lần gửi trước' });
        return;
      }
      await finish({ ...(await this.sendAll(text)), textHash });
    } catch (e) {
      this.log.error(`${time}: ${(e as Error).message}`);
      await finish({ note: 'Hệ thống gặp lỗi khi gửi' });
    }
  }

  /** One after the other; one person's problem does not stop the rest. Not repeated by itself: better one missing than two of the same. */
  private async sendAll(text: string): Promise<SendResult> {
    if (!this.zalo.configured) return { sent: 0, total: 0, note: 'Zalo chưa được nối' };
    const people = await this.prisma.reportReceiver.findMany({ select: { name: true, address: true }, orderBy: { id: 'asc' } });
    if (people.length === 0) return { sent: 0, total: 0, note: 'Chưa có người nhận' };
    const problems: string[] = [];
    for (const p of people) {
      const why = await this.zalo.send(p.address, text);
      if (why) problems.push(`${p.name}: ${why}`);
    }
    return { sent: people.length - problems.length, total: people.length, note: problems.length ? problems.join('; ').slice(0, 500) : null };
  }

  /** The message about the newest day with data; null when there is none yet. */
  async text(): Promise<string | null> {
    const meta = await this.dash.meta();
    if (!meta) return null;
    const date = meta.lastDate;
    const weekAgo = new Date(Date.parse(date) - 6 * 86_400_000).toISOString().slice(0, 10);
    const [[day], branches, late7, open] = await Promise.all([this.dash.days(date, date), this.dash.branchDay(date), this.dash.topLate(weekAgo, date, 50), this.errors.openCounts()]);
    return morningText({ date, day, branches, late7, openErrors: open.attendance, link: process.env.WEB_URL?.trim() || undefined });
  }
}
