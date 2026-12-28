// Marketing: what the API gives, and the words of the page. Plan: plans/2026-12-28-customer-messages.md
import dayjs from 'dayjs';
import { api } from '../api';
import { weekday } from '../sales/view';

export type Group = 'repaired' | 'service' | 'away';
export type Unit = 'day' | 'month';
export type Template = { key: string; name: string; price: number };
export type State = 'draft' | 'soon' | 'running' | 'ended';
/** `hour`: of sending. `nextOn`: day of its next sending. `next`: people of the next sending. `people`: size of the group. `started`: the start day can not change any more. */
export type Message = {
  id: number; group: Group; waitN: number; waitUnit: Unit; template: Template; hour: number; nextOn: string; startDay: string; endDay: string | null; liveFrom: string | null; liveBy: string | null;
  state: State; started: boolean; people: number; next: number; sentMonth: number;
};
/** `trial`: no Zalo OA yet, nothing really leaves the app. `hours`: to choose from. */
export type Overview = { trial: boolean; hours: number[]; groups: Record<Group, { waits: { n: number; unit: Unit }[]; templates: Template[] }>; messages: Message[] };
export type Input = { group: Group; waitN: number; waitUnit: Unit; template: string; hour: number; startDay: string; endDay: string | null };
/** null: starts later than the next day, so nobody knows yet. */
export type First = { liveFrom: string; people: number | null; cost: number | null };
export type NextPerson = { messageId: number; customerId: number; lastRepair: string; send: boolean; name: string | null; phone: string; bike: string | null; branch: string };
export type Stop = { customerId: number | null; name: string | null; phone: string; who: string; at: string };
export type SentState = 'sending' | 'sent' | 'delivered' | 'failed' | 'unknown';
export type Show = 'all' | 'arrived' | 'waiting' | 'failed';
export type Sent = { id: number; day: string; at: string; dayTotal: number; customerId: number | null; phone: string; name: string | null; template: string; state: SentState; reason: string | null };
export type History = { trial: boolean; counts: Record<Show, number>; rows: Sent[] };

export const loadMessages = () => api<Overview>('/messages');
export const saveMessage = (id: number | null, json: Input) => api<{ id: number }>(id === null ? '/messages' : `/messages/${id}`, { method: id === null ? 'POST' : 'PUT', json });
export const runMessage = (id: number) => api<{ id: number; liveFrom: string }>(`/messages/${id}/run`, { method: 'POST' });
export const stopMessage = (id: number) => api(`/messages/${id}/stop`, { method: 'POST' });
export const loadFirst = (i: Input, id: number | null) =>
  api<First>(`/messages/first?${new URLSearchParams({ group: i.group, waitN: String(i.waitN), waitUnit: i.waitUnit, template: i.template, hour: String(i.hour), startDay: i.startDay, ...(i.endDay && { endDay: i.endDay }), ...(id !== null && { id: String(id) }) })}`);
export const loadNext = () => api<{ people: NextPerson[] }>('/messages/next');
export const chooseNext = (p: NextPerson, send: boolean) => api(`/messages/${p.messageId}/next/${p.customerId}`, { method: 'PUT', json: { send } });
export const loadHistory = (q: string, show: Show, page: number) => api<History>(`/messages/history?${new URLSearchParams({ q, show, page: String(page) })}`);
export const loadStops = () => api<Stop[]>('/messages/stops');
export const setStop = (customerId: number, stop: boolean) => (stop ? api('/messages/stops', { method: 'POST', json: { customerId } }) : api(`/messages/stops/${customerId}`, { method: 'DELETE' }));

// ---------- words ----------

export const GROUP_ORDER: Group[] = ['repaired', 'service', 'away'];
export const GROUP_NAME: Record<Group, string> = { repaired: 'Vừa sửa xe xong', service: 'Tới hạn bảo dưỡng', away: 'Lâu chưa quay lại' };
export const STATE_NAME: Record<State, string> = { draft: 'Nháp', soon: 'Sắp chạy', running: 'Đang chạy', ended: 'Đã kết thúc' };
export const count = (n: number) => n.toLocaleString('vi-VN');
export const dmy = (day: string) => day.split('-').reverse().join('/');
export const dm = (day: string) => dmy(day).slice(0, 5);

export const waitText = (n: number, unit: Unit) => `${n} ${unit === 'day' ? 'ngày' : 'tháng'}`;
/** Agreed with the user: 1 day, 3 months, 6 months. */
export const usualWait = (g: Group, waits: { n: number; unit: Unit }[]) => waits.find((w) => g === 'service' && w.n === 3) ?? waits[0];
export const afterText = (g: Group) => (g === 'repaired' ? 'sau khi sửa' : 'sau lần sửa cuối');
/** The size of the group. `today`: for the name of the month. */
export const peopleText = (m: Pick<Message, 'group' | 'people'>, today: string) =>
  `${count(m.people)} khách ${m.group === 'repaired' ? 'trong 7 ngày qua' : m.group === 'service' ? `tới hạn trong tháng ${Number(today.slice(5, 7))}` : 'chưa quay lại'}`;

/** What will happen, under the name of the template. */
export function planText(m: Pick<Message, 'state' | 'next' | 'hour' | 'startDay' | 'endDay' | 'liveFrom'>): string {
  const until = m.endDay ? `, đến hết ${dmy(m.endDay)}` : '';
  if (m.state === 'draft') return 'Đang là nháp, không gửi cho ai';
  if (m.state === 'ended') return `Đã dừng sau ngày ${dmy(m.endDay!)}`;
  if (m.state === 'soon') return `${m.hour}:00 mỗi ngày. Bắt đầu ${dmy(m.liveFrom!)}${until}`;
  return `${m.hour}:00 mỗi ngày, lần tới ${count(m.next)} khách. Từ ${dmy(m.liveFrom!)}${until}`;
}

/** For the example message: the day of the last repair of somebody who gets it today. */
export const sampleDay = (today: string, n: number, unit: Unit) => dmy(dayjs(today).subtract(n, unit).format('YYYY-MM-DD'));

/** "9:00 sáng mai", "14:00 chiều nay", or with the day. */
export function timeText(hour: number, day: string, today: string): string {
  const part = hour < 11 ? 'sáng' : hour < 13 ? 'trưa' : hour < 18 ? 'chiều' : 'tối';
  return `${hour}:00 ${day === today ? `${part} nay` : day === plusDays(today, 1) ? `${part} mai` : `ngày ${dmy(day)}`}`;
}
/** The sending to show on top: the nearest one that has people, else the nearest. null: nothing runs. `later`: the one after it that has people. */
export function nearest(messages: Message[]): { hour: number; day: string; own: Message[]; people: number; later: { hour: number; day: string; people: number } | null } | null {
  const slots = new Map<string, Message[]>();
  for (const m of messages) {
    if (m.state !== 'running') continue;
    const key = `${m.nextOn} ${String(m.hour).padStart(2, '0')}`;
    slots.set(key, [...(slots.get(key) ?? []), m]);
  }
  const all = [...slots].sort(([a], [b]) => a.localeCompare(b)).map(([, own]) => ({ hour: own[0].hour, day: own[0].nextOn, own, people: own.reduce((n, m) => n + m.next, 0) }));
  const full = all.filter((s) => s.people > 0);
  return all.length ? { ...(full[0] ?? all[0]), later: full[1] ?? null } : null;
}
export const plusDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
export const longDay = (day: string) => `${weekday(day)} ${dmy(day)}`;
export const clock = (at: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(at));

/** The same rules as the API, said before saving. null = fine. */
export function dayError(startDay: string | null, endDay: string | null, started: boolean, today: string): string | null {
  if (!startDay) return 'Chọn ngày bắt đầu.';
  const from = started ? today : startDay > today ? startDay : plusDays(today, 1);
  return endDay && endDay < from ? 'Ngày kết thúc không được trước ngày bắt đầu hoặc đã qua.' : null;
}

/** Rows of the page: by group, then the shorter wait. */
export const inOrder = (l: Message[]) => {
  const days = (m: Message) => m.waitN * (m.waitUnit === 'day' ? 1 : 30);
  return [...l].sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || days(a) - days(b) || a.id - b.id);
};

/** Without an OA nothing was sent, whatever the row says. */
export function sentText(s: Pick<Sent, 'state' | 'reason'>, trial: boolean): { tone: 'ok' | 'wait' | 'bad' | 'trial'; text: string; more?: string } {
  if (trial) return { tone: 'trial', text: 'Chạy thử, không gửi thật' };
  switch (s.state) {
    case 'delivered': return { tone: 'ok', text: 'Đã tới máy' };
    case 'failed': return { tone: 'bad', text: 'Không gửi được', more: s.reason ?? undefined };
    case 'unknown': return { tone: 'bad', text: 'Không rõ đã gửi chưa', more: 'App không gửi lại, để khách không nhận hai lần' };
    case 'sending': return { tone: 'wait', text: 'Đang gửi' };
    default: return { tone: 'wait', text: 'Đang chờ tới máy', more: 'Máy khách có thể đang tắt mạng' };
  }
}
