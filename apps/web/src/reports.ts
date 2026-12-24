// Thông báo: when and to whom the attendance message is sent. The API sends it; the page only sets it up.
import dayjs from 'dayjs';
import { api } from './api';

export type SendResult = { sent: number; total: number; note: string | null };
export type Overview = {
  enabled: boolean;
  times: string[]; // "HH:MM"
  receivers: { id: number; name: string; channel: 'zalo' }[];
  last: (SendResult & { createdAt: string; time: string | null }) | null;
  zalo: { ready: boolean; botName: string | null; problem: string | null };
};
export const MAX_TIMES = 3;

export const loadOverview = () => api<Overview>('/reports/settings');
export const saveSettings = (json: { enabled: boolean; times: string[] }) => api('/reports/settings', { method: 'PUT', json });
export const newCode = () => api<{ code: string; botName: string; minutes: number }>('/reports/receivers/code', { method: 'POST' });
export const removeReceiver = (id: number) => api(`/reports/receivers/${id}`, { method: 'DELETE' });
export const sendTest = () => api<SendResult>('/reports/test', { method: 'POST' });

/** The hour a new line starts with: start of the day, end of the day, then noon. */
export const nextTime = (times: string[]) => ['08:30', '18:00', '12:00', '20:00'].find((t) => !times.includes(t))!;

/** "08:30", "08:30 và 18:00", "08:30, 12:00 và 18:00" */
export const listTimes = (times: string[]) => times.join(', ').replace(/, ([^,]*)$/, ' và $1');

export function resultText({ sent, total, note }: SendResult): string {
  if (sent === 0) return `chưa gửi. ${note ?? ''}`.trim();
  return `đã gửi ${sent}/${total} người${note ? `. Chưa gửi được: ${note}` : ''}`;
}
export const lastText = (l: NonNullable<Overview['last']>) => `Lần gần nhất: ${dayjs(l.createdAt).format('HH:mm DD/MM')}${l.time === null ? ' (gửi thử)' : ''}, ${resultText(l)}`;

/** Switched on, but nothing can go out: what is missing. null = fine, or switched off. */
export function blocker(o: Overview): string | null {
  if (!o.enabled) return null;
  if (!o.zalo.ready) return 'Đang bật nhưng chưa gửi được, vì Zalo chưa được nối.';
  if (o.receivers.length === 0) return 'Đang bật nhưng chưa có người nhận. Hãy bấm Thêm người nhận.';
  return null;
}
