import { createHash, randomInt } from 'node:crypto';
import { BadRequestException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { DashboardService } from '../dashboard/dashboard.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { LogService } from '../log/log.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type DayRow, onlyWaits } from '../sales/sales.sql.js';
import { SalesService } from '../sales/sales.service.js';
import { type MorningInput, morningText } from './morning.js';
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
    private readonly sales: SalesService,
    private readonly zalo: ZaloBot,
    @Optional() private readonly logs?: LogService,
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
    await this.zalo.send(msg.chatId, 'Đã nối. Bạn sẽ nhận báo cáo mỗi ngày của Hoàng Gia ở đây.');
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
    const message = await this.compose(now);
    if (!message) throw new BadRequestException('Chưa có số liệu để gửi.');
    const res = await this.sendAll(message.text);
    await this.prisma.reportLog.create({ data: { day: new Date(vnDay(now)), time: null, ...res } });
    return res;
  }

  /** Called every half minute by the timer. */
  async tick(now = Date.now()): Promise<void> {
    const s = await this.prisma.reportSetting.findUnique({ where: { id: 1 } });
    if (!s?.enabled) return;
    for (const time of dueTimes(s.times, now, s.updatedAt.getTime())) await this.sendPlanned(now, time);
  }

  private async sendPlanned(now: number, time: string) {
    const day = new Date(vnDay(now));
    let id: number;
    try {
      ({ id } = await this.prisma.reportLog.create({ data: { day, time, note: 'Đang gửi' }, select: { id: true } }));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return; // done already, or another server has it
      throw e;
    }
    const finish = (data: Partial<SendResult> & { textHash?: string }) => this.prisma.reportLog.update({ where: { id }, data });
    try {
      const message = await this.compose(now);
      if (!message) {
        await finish({ note: 'Chưa có số liệu' });
        return;
      }
      const textHash = createHash('sha256').update(message.key).digest('hex');
      const before = await this.prisma.reportLog.findFirst({ where: { time: { not: null }, sent: { gt: 0 } }, select: { textHash: true }, orderBy: { id: 'desc' } });
      if (before?.textHash === textHash) {
        await finish({ note: 'Số liệu chưa có gì mới so với lần gửi trước' });
        return;
      }
      await finish({ ...(await this.sendAll(message.text)), textHash });
    } catch (e) {
      this.log.error(`${time}: ${(e as Error).message}`);
      this.logs?.problem('job', e, { route: 'Gửi Zalo' });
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

  /** The message of this moment, and what tells it apart from the last one. null: the app has no numbers at all yet. */
  async compose(now = Date.now()): Promise<{ text: string; key: string } | null> {
    const today = vnDay(now);
    const [[day], shops, people, all, sales] = await Promise.all([this.dash.days(today, today), this.dash.branchDay(today), this.dash.people(today), this.dash.branches(), this.sales.days(today)]);
    if (!day && !sales.lastDate && !(await this.dash.meta())) return null;
    const names = new Map(all.map((b) => [b.code, b.name]));
    const nameOf = (code: string) => names.get(code) ?? code;
    const person = (p: { name: string; branchCode: string }) => ({ name: p.name, branch: nameOf(p.branchCode) });
    const text = morningText({
      today,
      morning: new Date(now).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }) < '12',
      attendance: day
        ? {
            staffTotal: day.staffTotal,
            present: day.present,
            off: day.off,
            late: people.filter((p) => p.status === 'late').map((p) => ({ ...person(p), firstIn: p.firstIn, lateMin: p.lateMin })),
            absent: people.filter((p) => p.status === 'absent').map(person),
            notSent: shops.filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0).map((b) => b.name),
          }
        : null,
      sales: sales.lastDate ? await this.monthOf(sales.lastDate, sales.days, all) : null,
      link: process.env.WEB_URL?.trim() || undefined,
    });
    // The first line is only the day. Without punches of today it does not count as news, so a holiday is not reported every morning again.
    const body = text.slice(text.indexOf('\n'));
    return { text, key: day ? today + body : body };
  }

  /** The same comparison as "Tháng" on Kinh doanh, up to the newest day that is over. */
  private async monthOf(lastDate: string, days: DayRow[], all: { code: string; name: string }[]): Promise<MorningInput['sales']> {
    const month = (await this.sales.compare(lastDate)).find((p) => p.key === 'month')!;
    const rows = new Map(days.filter((r) => r.date === lastDate).map((r) => [r.code, r]));
    const waits = (code: string) => rows.has(code) && onlyWaits(rows.get(code)!);
    const names = new Map(all.map((b) => [b.code, b.name]));
    return { ...month, noBook: all.filter((b) => !rows.has(b.code)).map((b) => b.name), waits: all.filter((b) => waits(b.code)).map((b) => b.name), branches: month.branches.map((b) => ({ ...b, name: names.get(b.code) ?? b.code })) };
  }
}
