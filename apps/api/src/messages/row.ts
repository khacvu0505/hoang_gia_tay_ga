// Between a row of customer_message and the shapes the rules and the page use.
import type { CustomerMessage } from '../generated/prisma/client.js';
import type { Message } from './due.js';
import type { MessageInput } from './input.js';

export const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const toMessage = (m: CustomerMessage): Message => ({ id: m.id, wait: { n: m.waitN, unit: m.waitUnit }, hour: m.sendHour, endDay: m.endDay && ymd(m.endDay), liveFrom: m.liveFrom && ymd(m.liveFrom) });
export const columns = (i: MessageInput) => ({ group: i.group, waitN: i.wait.n, waitUnit: i.wait.unit, template: i.template, sendHour: i.hour, startDay: asDate(i.startDay), endDay: i.endDay ? asDate(i.endDay) : null });
