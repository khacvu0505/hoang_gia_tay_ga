// Kết nối phần mềm: types, API calls, and how one day of received data reads.
import { api, apiUrl } from '../api';

export type ReceivedDay = { date: string; received: number; missing: number; /** Which ones, in order. */ missingCodes: string[]; closed: number; companyClosed: boolean };
export type ApiKey = { id: number; name: string; lastChars: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null };

export const loadDays = () => api<ReceivedDay[]>('/sources/attendance/days');
export const loadKeys = () => api<ApiKey[]>('/sources/keys');
export const createKey = (name: string) => api<{ id: number; name: string; key: string }>('/sources/keys', { method: 'POST', json: { name } });
export const revokeKey = (id: number) => api(`/sources/keys/${id}`, { method: 'DELETE' });
export const recalculate = (from: string, to: string) => api<{ from: string; to: string }>('/summary/rebuild', { method: 'POST', json: { from, to } });

export type DayState = { kind: 'full' | 'partial' | 'none' | 'closed' | 'waiting'; text: string };

/** Data that came wins over a closure: it is there to look at. Today without data is normal, not a problem. */
export function dayState(d: ReceivedDay, today: string): DayState {
  if (d.received > 0) {
    return d.missing > 0 ? { kind: 'partial', text: `Thiếu ${d.missing} chi nhánh` } : { kind: 'full', text: `Đủ ${d.received} chi nhánh` };
  }
  if (d.companyClosed || (d.closed > 0 && d.missing === 0)) return { kind: 'closed', text: 'Nghỉ' };
  return d.date >= today ? { kind: 'waiting', text: 'Chưa gửi' } : { kind: 'none', text: 'Chưa nhận' };
}

const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

/** What the person who puts in the file still has to do. Days before the first received one are not asked for. */
export function dailyTask(days: ReceivedDay[], today: string): { done: boolean; lines: string[] } {
  const first = days.findIndex((d) => d.received > 0);
  if (first < 0) return { done: false, lines: ['Chưa có dữ liệu chấm công trong 14 ngày gần đây.'] };
  const past = days.slice(first).filter((d) => d.date < today);
  const none = past.filter((d) => dayState(d, today).kind === 'none');
  const partial = past.filter((d) => dayState(d, today).kind === 'partial');
  const lines = [
    ...(none.length ? [`Chưa có dữ liệu ngày ${none.map((d) => dm(d.date)).join(', ')}.`] : []),
    ...partial.map((d) => `Ngày ${dm(d.date)} còn thiếu ${d.missing} chi nhánh: ${d.missingCodes.join(', ')}.`),
  ];
  return lines.length ? { done: false, lines } : { done: true, lines: ['Đã đủ dữ liệu đến hết hôm qua.'] };
}

export const PUSH_URL = apiUrl('/ingest/attendance');

/** A ready command for the technician. The key is never filled in for them: it is shown only once. */
export const EXAMPLE = `curl -X POST '${PUSH_URL}' \\
  -H 'Content-Type: application/json' \\
  -H 'X-API-Key: <KHOÁ>' \\
  -d '{"rows":[
    {"staff_code":"NV001","branch_code":"CN01","punch_time":"2026-12-21 07:25:00","type":"in"},
    {"staff_code":"NV001","branch_code":"CN01","punch_time":"2026-12-21 17:35:00","type":"out"}
  ]}'`;
