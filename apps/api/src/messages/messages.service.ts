import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CustomerMessage } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { vnDay } from '../reports/schedule.js';
import { monthStart } from '../sales/periods.js';
import { addDays, atHour, type Due, liveFromOf, type Message, pickDue, repairRange, SEND_HOURS, sendDay, stateOf, type Visitor } from './due.js';
import { visitorsSql } from './due.sql.js';
import { checkEnd, type HistoryQuery, type MessageInput } from './input.js';
import { hidePhone, historyCountsSql, historySql, lastDaysSql, type Person, personsSql, type SentRow } from './people.sql.js';
import { asDate, columns, toMessage, ymd } from './row.js';
import { Sender } from './sender.js';
import { GROUPS, templateOf } from './templates.js';

const NOT_FOUND = 'Không tìm thấy tin nhắn này.';
/** For a message that is not saved yet: last among equals, as it will be. */
const NEW_ID = 2 ** 31 - 1;

/** The day of the next sending at `hour`: today until the hour comes. */
export const nextDay = (now: number, hour: number) => (now < atHour(vnDay(now), hour) ? vnDay(now) : addDays(vnDay(now), 1));

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: Sender,
  ) {}

  private async one(id: number): Promise<CustomerMessage> {
    const m = await this.prisma.customerMessage.findUnique({ where: { id } });
    if (!m) throw new NotFoundException(NOT_FOUND);
    return m;
  }

  async live(): Promise<(Message & { changedAt: Date })[]> {
    return (await this.prisma.customerMessage.findMany({ where: { liveFrom: { not: null } } })).map((m) => ({ ...toMessage(m), changedAt: m.updatedAt }));
  }

  /** Who gets what on `day`, over all messages and hours: at most one for a person. Counts what was approved until `before`. `had`: what goes out earlier than that. */
  async due(messages: Message[], day: string, before: number, had: Due[] = []): Promise<Due[]> {
    const ranges = messages.flatMap((m) => repairRange(m, day) ?? []);
    if (ranges.length === 0) return [];
    const visitors = await this.prisma.$queryRaw<Visitor[]>(visitorsSql(ranges, day, before, this.sender.trial));
    return pickDue(messages, had.length ? visitors.map((v) => ({ ...v, done: [...v.done, ...had.filter((h) => h.customerId === v.customerId).map((h) => h.messageId)] })) : visitors, day);
  }

  /** The next sending of each message: later today for some, tomorrow for the others. `dayOf` names the day of each. */
  private async upcoming(messages: Message[], dayOf: (m: Message) => string): Promise<Due[]> {
    const all: Due[] = [];
    for (const day of [...new Set(messages.map(dayOf))].toSorted()) {
      const mine = messages.filter((m) => dayOf(m) === day);
      const due = await this.due(messages, day, atHour(day, Math.min(...mine.map((m) => m.hour))), all);
      all.push(...due.filter((d) => mine.some((m) => m.id === d.messageId)));
    }
    return all;
  }

  /** Everything the page shows. */
  async overview(now = Date.now()) {
    const today = vnDay(now);
    const [rows, days, sent] = await Promise.all([
      this.prisma.customerMessage.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.$queryRaw<{ day: string; people: number }[]>(lastDaysSql(today)),
      this.prisma.messageSend.groupBy({ by: ['messageId'], where: { trial: this.sender.trial, state: { in: ['sent', 'delivered'] }, sendDay: { gte: asDate(monthStart(today)) } }, _count: true }),
    ]);
    const due = await this.upcoming(rows.filter((m) => m.liveFrom).map(toMessage), (m) => nextDay(now, m.hour));
    const people = (fits: (last: string) => boolean) => days.reduce((n, d) => (fits(d.day) ? n + d.people : n), 0);
    /** The size of the group in words of the page: repaired in the last 7 days, due this month, not back since. */
    const size = ({ group, waitN: n, waitUnit: unit }: CustomerMessage) => {
      if (group === 'repaired') return people((last) => last > addDays(today, -7));
      const on = (last: string) => sendDay(last, { n, unit });
      return group === 'service' ? people((last) => on(last).slice(0, 7) === today.slice(0, 7)) : people((last) => on(last) <= today);
    };
    return {
      trial: this.sender.trial, hours: SEND_HOURS, groups: GROUPS,
      messages: rows.map((m) => {
        const next = due.filter((d) => d.messageId === m.id).length;
        const nextOn = nextDay(now, m.sendHour);
        return {
          id: m.id, group: m.group, waitN: m.waitN, waitUnit: m.waitUnit, template: templateOf(m.template), hour: m.sendHour, nextOn,
          startDay: ymd(m.startDay), endDay: m.endDay && ymd(m.endDay), liveFrom: m.liveFrom && ymd(m.liveFrom), liveBy: m.liveBy,
          state: stateOf(toMessage(m), nextOn), started: !!m.liveFrom && ymd(m.liveFrom) <= today,
          people: size(m), next, sentMonth: sent.find((s) => s.messageId === m.id)?._count ?? 0,
        };
      }),
    };
  }

  // ---------- setting up ----------

  async create(input: MessageInput) {
    const { id } = await this.prisma.customerMessage.create({ data: columns(input), select: { id: true } });
    return { id };
  }

  /** Once it has started the start day stays. Once somebody was on its list, group and template stay too: the history names them. */
  async update(id: number, input: MessageInput, now = Date.now()) {
    const m = await this.one(id);
    const today = vnDay(now);
    const started = !!m.liveFrom && ymd(m.liveFrom) <= today;
    if ((m.group !== input.group || m.template !== input.template) && (await this.prisma.messageSend.count({ where: { messageId: id } }))) throw new ConflictException('Tin này đã gửi cho khách nên không đổi nhóm khách hay mẫu tin được. Hãy thêm tin mới.');
    const startDay = started ? ymd(m.startDay) : input.startDay;
    const liveFrom = !m.liveFrom ? null : started ? ymd(m.liveFrom) : liveFromOf(startDay, today);
    if (liveFrom && input.endDay) checkEnd(input.endDay, started ? today : liveFrom);
    // Only if it is still in the state that was read: somebody may have pressed Chạy or Chuyển về nháp just now.
    const { count } = await this.prisma.customerMessage.updateMany({ where: { id, liveFrom: m.liveFrom }, data: { ...columns({ ...input, startDay }), liveFrom: liveFrom && asDate(liveFrom) } });
    if (!count) throw new ConflictException('Tin này vừa được người khác thay đổi. Hãy tải lại trang.');
    return { id };
  }

  /** Nháp → Đang chạy. From the start day, or tomorrow when that has passed. */
  async run(id: number, who: string, now = Date.now()) {
    const m = await this.one(id);
    if (m.liveFrom) return { id, liveFrom: ymd(m.liveFrom) };
    const liveFrom = liveFromOf(ymd(m.startDay), vnDay(now));
    if (m.endDay) checkEnd(ymd(m.endDay), liveFrom);
    await this.prisma.customerMessage.updateMany({ where: { id, liveFrom: null }, data: { liveFrom: asDate(liveFrom), liveBy: who } });
    return { id, liveFrom };
  }

  async stop(id: number) {
    const { count } = await this.prisma.customerMessage.updateMany({ where: { id }, data: { liveFrom: null, liveBy: null } });
    if (!count) throw new NotFoundException(NOT_FOUND);
    return { id };
  }

  /** For the question before running, also for a message that is not saved yet. `people` null: starts later, not known today. */
  async first(input: MessageInput, id: number | null, now = Date.now()) {
    const today = vnDay(now);
    const liveFrom = liveFromOf(input.startDay, today);
    if (input.endDay) checkEnd(input.endDay, liveFrom);
    if (liveFrom > addDays(today, 1)) return { liveFrom, people: null, cost: null };
    const me: Message = { id: id ?? NEW_ID, wait: input.wait, hour: input.hour, endDay: input.endDay, liveFrom };
    const due = await this.upcoming([...(await this.live()).filter((m) => m.id !== me.id), me], (m) => (m === me ? liveFrom : nextDay(now, m.hour)));
    const people = due.filter((d) => d.messageId === me.id).length;
    return { liveFrom, people, cost: people * templateOf(input.template).price };
  }

  // ---------- the next sending ----------

  async next(now = Date.now()) {
    const live = await this.live();
    const running = live.filter((m) => stateOf(m, nextDay(now, m.hour)) === 'running');
    const [due, out] = await Promise.all([
      this.upcoming(live, (m) => nextDay(now, m.hour)),
      this.prisma.messageSend.findMany({ where: { trial: this.sender.trial, state: 'left_out', OR: running.map((m) => ({ messageId: m.id, sendDay: asDate(nextDay(now, m.hour)) })) }, select: { messageId: true, phone: true, repairDay: true } }),
    ]);
    const known = out.length ? await this.prisma.customer.findMany({ where: { phone: { in: out.map((o) => o.phone) } }, select: { id: true, phone: true } }) : [];
    const idOf = new Map(known.map((c) => [c.phone, c.id]));
    const all = [...due.map((d) => ({ ...d, send: true })), ...out.flatMap((o) => (idOf.has(o.phone) ? [{ messageId: o.messageId, customerId: idOf.get(o.phone)!, lastRepair: ymd(o.repairDay), send: false }] : []))];
    const persons = all.length ? await this.prisma.$queryRaw<Person[]>(personsSql([...new Set(all.map((a) => a.customerId))], addDays(vnDay(now), 1))) : [];
    const byId = new Map(persons.map((p) => [p.id, p]));
    const people = all.toSorted((a, b) => a.customerId - b.customerId).flatMap(({ messageId, customerId, lastRepair, send }) => {
      const p = byId.get(customerId);
      return p ? [{ messageId, customerId, lastRepair, send, name: p.name, phone: hidePhone(p.phone), bike: p.bike, branch: p.branch }] : [];
    });
    return { people };
  }

  /** The tick beside a name: off = not this time, for this repair. On again only while that sending has not come. */
  async choose(id: number, customerId: number, send: boolean, now = Date.now()) {
    const day = nextDay(now, (await this.one(id)).sendHour);
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId }, select: { phone: true } });
    if (!customer) throw new NotFoundException('Không tìm thấy khách này.');
    const row = { messageId: id, phone: customer.phone, sendDay: asDate(day), trial: this.sender.trial, state: 'left_out' as const };
    if (send) await this.prisma.messageSend.deleteMany({ where: row });
    else {
      const d = (await this.upcoming(await this.live(), (m) => nextDay(now, m.hour))).find((x) => x.messageId === id && x.customerId === customerId);
      if (d) await this.prisma.messageSend.createMany({ data: [{ ...row, repairDay: asDate(d.lastRepair) }], skipDuplicates: true });
      else if (!(await this.prisma.messageSend.count({ where: row }))) throw new ConflictException('Khách này không còn trong danh sách gửi. Hãy tải lại trang.');
    }
    return { customerId, send };
  }

  // ---------- sent, and people who asked to stop ----------

  async history(query: HistoryQuery) {
    const [rows, [counts]] = await Promise.all([
      this.prisma.$queryRaw<SentRow[]>(historySql(query, this.sender.trial)),
      this.prisma.$queryRaw<Record<HistoryQuery['show'], number>[]>(historyCountsSql(query.q, this.sender.trial)),
    ]);
    return { trial: this.sender.trial, counts, rows: rows.map((r) => ({ ...r, phone: hidePhone(r.phone), template: templateOf(r.template).name })) };
  }

  async stops() {
    const rows = await this.prisma.messageStop.findMany({ orderBy: { at: 'desc' } });
    const customers = await this.prisma.customer.findMany({ where: { phone: { in: rows.map((r) => r.phone) } }, select: { id: true, phone: true, name: true } });
    const byPhone = new Map(customers.map((c) => [c.phone, c]));
    return rows.map((r) => ({ customerId: byPhone.get(r.phone)?.id ?? null, name: byPhone.get(r.phone)?.name ?? null, phone: hidePhone(r.phone), who: r.who, at: r.at }));
  }

  async setStop(customerId: number, stop: boolean, who: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId }, select: { phone: true } });
    if (!customer) throw new NotFoundException('Không tìm thấy khách này.');
    if (stop) await this.prisma.messageStop.createMany({ data: [{ phone: customer.phone, who }], skipDuplicates: true });
    else await this.prisma.messageStop.deleteMany({ where: { phone: customer.phone } });
    return { customerId, stop };
  }
}
