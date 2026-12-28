// What the page may send. Throws 400 with a sentence the page can show.
import { BadRequestException } from '@nestjs/common';
import { isDay } from '../sales/periods.js';
import { SEND_HOURS, type Wait } from './due.js';
import { type Group, GROUPS, isGroup } from './templates.js';

export type MessageInput = { group: Group; wait: Wait; template: string; hour: number; startDay: string; endDay: string | null };
export type HistoryQuery = { q: string; show: 'all' | 'arrived' | 'waiting' | 'failed'; page: number };

const bad = (text: string): never => {
  throw new BadRequestException(text);
};

/** { group, waitN, waitUnit, template, hour, startDay, endDay: day | null }; numbers may be text, as in a query string. */
export function parseMessage(body: unknown): MessageInput {
  const b = (body ?? {}) as Record<string, unknown>;
  if (!isGroup(b.group)) return bad('Chọn nhóm khách.');
  const { waits, templates } = GROUPS[b.group];
  const wait = waits.find((w) => String(w.n) === String(b.waitN) && w.unit === b.waitUnit) ?? bad('Chọn thời gian chờ có trong danh sách.');
  const template = templates.find((t) => t.key === b.template)?.key ?? bad('Chọn mẫu tin có trong danh sách.');
  const hour = SEND_HOURS.find((h) => String(h) === String(b.hour)) ?? bad('Chọn giờ gửi có trong danh sách.');
  const { startDay } = b;
  const endDay = b.endDay || null;
  if (!isDay(startDay)) return bad('Chọn ngày bắt đầu.');
  if (endDay !== null && !isDay(endDay)) return bad('Ngày kết thúc chưa đúng.');
  if (endDay && endDay < startDay) return bad('Ngày kết thúc không được trước ngày bắt đầu.');
  return { group: b.group, wait, template, hour, startDay, endDay };
}

/** `from`: the first day it can still send. */
export function checkEnd(endDay: string, from: string) {
  if (endDay < from) bad('Ngày kết thúc đã qua hoặc trước lần gửi đầu tiên. Hãy đổi ngày kết thúc.');
}

export function parseSend(body: unknown): boolean {
  const { send } = (body ?? {}) as Record<string, unknown>;
  return typeof send === 'boolean' ? send : bad('send must be true or false.');
}

export function parseCustomerId(body: unknown): number {
  const { customerId } = (body ?? {}) as Record<string, unknown>;
  return Number.isInteger(customerId) && (customerId as number) > 0 ? (customerId as number) : bad('customerId must be a number.');
}

const SHOW = ['all', 'arrived', 'waiting', 'failed'] as const;
export function parseHistory(q: unknown, show: unknown, page: unknown): HistoryQuery {
  const s = show === undefined ? 'all' : (SHOW.find((x) => x === show) ?? bad('show: all, arrived, waiting or failed.'));
  const p = page === undefined ? 1 : typeof page === 'string' && /^[1-9]\d{0,4}$/.test(page) ? Number(page) : bad('page must be a number from 1.');
  return { q: typeof q === 'string' ? q : '', show: s, page: p };
}
