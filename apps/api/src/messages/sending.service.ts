// The sendings of the day, each message at its own hour. The timer asks every half minute; one pass for each hour does the work.
import { Injectable, Logger, Optional } from '@nestjs/common';
import { LogService } from '../log/log.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { vnDay } from '../reports/schedule.js';
import { atHour, type Due, LAST_HOUR } from './due.js';
import { MessagesService } from './messages.service.js';
import { Sender } from './sender.js';
import { templateOf } from './templates.js';

/** The server was off at the hour: still send when it is back within this long. After that the people go on the list of tomorrow (LATE_DAYS). */
export const LATE_OK_MS = 3 * 3_600_000;
/** Between two groups of this size the app looks again: was a message stopped, did somebody ask to get nothing more? */
export const CHUNK = 20;

@Injectable()
export class SendingService {
  private readonly log = new Logger('Messages');
  /** In memory: after a restart the pass runs again and finds only the people without a row. */
  private readonly done = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly messages: MessagesService,
    private readonly sender: Sender,
    @Optional() private readonly logs?: LogService,
  ) {}

  /** Throws when the database fails: the next tick goes on with the people who have no row yet. */
  async tick(now = Date.now()): Promise<void> {
    const day = vnDay(now);
    if (now >= atHour(day, LAST_HOUR)) return;
    const live = await this.messages.live();
    const hours = [...new Set(live.map((m) => m.hour))].toSorted((a, b) => a - b);
    for (const hour of hours) {
      const late = now - atHour(day, hour);
      if (late >= 0 && late < LATE_OK_MS && !this.done.has(`${day} ${hour}`)) await this.sendHour(live, day, hour);
    }
  }

  private async sendHour(live: Awaited<ReturnType<MessagesService['live']>>, day: string, hour: number): Promise<void> {
    const at = atHour(day, hour);
    // Changed after its hour, for example moved here from a later one: the page said tomorrow, so it waits.
    const mine = new Set(live.filter((m) => m.hour === hour && +m.changedAt < at).map((m) => m.id));
    // Over all messages, so that somebody whose message comes at another hour does not get two today.
    const due = mine.size ? (await this.messages.due(live, day, at)).filter((d) => mine.has(d.messageId)) : [];
    let sent = 0;
    for (let i = 0; i < due.length; i += CHUNK) sent += await this.sendSome(due.slice(i, i + CHUNK), day);
    this.done.add(`${day} ${hour}`);
    if (due.length) this.log.log(`${day} ${hour}:00: ${sent} of ${due.length} sent${this.sender.trial ? ' (trial, nothing left the app)' : ''}`);
  }

  private async sendSome(due: Due[], day: string): Promise<number> {
    const [live, stops] = await Promise.all([
      this.prisma.customerMessage.findMany({ where: { liveFrom: { not: null } }, select: { id: true, template: true } }),
      this.prisma.messageStop.findMany({ where: { phone: { in: due.map((d) => d.phone) } }, select: { phone: true } }),
    ]);
    const templates = new Map(live.map((m) => [m.id, templateOf(m.template)]));
    const stopped = new Set(stops.map((s) => s.phone));
    let sent = 0;
    for (const d of due) {
      const template = templates.get(d.messageId);
      if (template && !stopped.has(d.phone) && (await this.sendOne(d, day, template))) sent++;
    }
    return sent;
  }

  /** The row comes first. Another server, or a pass before a restart, has it already: not sent again. */
  private async sendOne(d: Due, day: string, template: { key: string; price: number }): Promise<boolean> {
    const key = { messageId: d.messageId, phone: d.phone, repairDay: new Date(d.lastRepair), trial: this.sender.trial };
    const { count } = await this.prisma.messageSend.createMany({ data: [{ ...key, sendDay: new Date(day), state: 'sending', price: template.price }], skipDuplicates: true });
    if (!count) return false;
    const row = await this.prisma.messageSend.findUniqueOrThrow({ where: { messageId_phone_repairDay_trial: key }, select: { id: true } });
    let outcome;
    try {
      outcome = await this.sender.send({ phone: d.phone, template: template.key, trackingId: `hg-${row.id}` });
    } catch (e) {
      // Stays "sending"; the history calls it "Không rõ" after a while.
      this.logs?.problem('job', e, { route: 'Marketing' });
      return false;
    }
    await this.prisma.messageSend.update({ where: { id: row.id }, data: outcome.ok ? { state: 'sent', zaloId: outcome.zaloId } : { state: 'failed', reason: outcome.reason.slice(0, 200) } });
    return outcome.ok;
  }
}
