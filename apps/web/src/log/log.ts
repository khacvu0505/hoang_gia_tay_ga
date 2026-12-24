// Nhật ký hệ thống: the calls, and the words on the page.
import dayjs from 'dayjs';
import { api } from '../api';

export type State = { name: string; state: 'ok' | 'bad' | 'off'; text: string };
export type Kind = 'error' | 'browser' | 'job' | 'slow';
export type Problem = { code: string; kind: Kind; count: number; people: number; first: string; last: string; text: string; route: string; page: string | null; who: string | null };
export type Change = { what: string; from: string | null; to: string | null };
export type Action = { id: number; at: string; who: string | null; text: string; status: number | null; detail: { changes?: Change[] } | null };
export type Time = { id: number; at: string; who: string | null; page: string | null; path: string | null; status: number | null; ms: number | null };
export type Detail = {
  code: string; kind: Kind; count: number; first: string; last: string; text: string; route: string; stack: string[]; agent: string | null;
  times: Time[]; changes: Pick<Action, 'id' | 'at' | 'who' | 'text'>[];
};
export type Filter = { who?: string; day?: string };

const query = (f: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams(Object.entries(f).flatMap(([k, v]) => (v === undefined || v === '' ? [] : [[k, String(v)]])));
  return q.size ? `?${q}` : '';
};
export const loadStatus = () => api<State[]>('/log/status');
export const loadProblems = (f: Filter) => api<Problem[]>(`/log/problems${query(f)}`);
export const loadProblem = (code: string) => api<Detail>(`/log/problems/${encodeURIComponent(code)}`);
export const loadActions = (f: Filter, before?: number) => api<{ rows: Action[]; more: boolean }>(`/log/actions${query({ ...f, before })}`);
export const reportCrash = (json: { text: string; stack: string; page: string }) => api<{ code: string }>('/log/browser', { method: 'POST', json });

export const KIND: Record<Kind, string> = { error: 'Lỗi máy chủ', browser: 'Trang bị lỗi', job: 'Việc tự chạy', slow: 'Chạy chậm' };
export const time = (d: string) => dayjs(d).format('HH:mm:ss DD/MM');
export const refused = (a: Pick<Action, 'status'>) => (a.status ?? 200) >= 400;

/** "12 lần, 3 người" / "1 lần, cn01": how big is it. */
export function sizeOf(p: Pick<Problem, 'count' | 'people' | 'who'>): string {
  const who = p.people > 1 ? `${p.people} người` : p.who;
  return `${p.count} lần${who ? `, ${who}` : ''}`;
}

/** Everything a developer (or an AI helper) needs, as plain text. */
export function forDev(d: Detail, page: (key: string) => string): string {
  const t = d.times[0];
  const lines = [
    `${d.code} · ${KIND[d.kind]} · ${d.count} lần, từ ${time(d.first)} đến ${time(d.last)}`,
    d.text,
    `Ở: ${d.route}${t?.path && t.path !== d.route.split(' ')[1] ? ` (${t.path})` : ''}${t?.page ? `, trang ${page(t.page)}` : ''}`,
    ...(t ? [`Lần cuối: ${[t.who ?? 'không rõ ai', t.status && `mã ${t.status}`, t.ms !== null && `${t.ms} ms`].filter(Boolean).join(', ')}`] : []),
    ...(d.agent ? [`Trình duyệt: ${d.agent}`] : []),
  ];
  if (d.stack.length) lines.push('', 'Vị trí trong code:', ...d.stack.map((s) => `  ${s}`));
  lines.push('', 'Thay đổi trong 30 phút trước đó:', ...(d.changes.length ? d.changes.map((c) => `  ${time(c.at)} ${c.who ?? '?'}: ${c.text}`) : ['  không có']));
  return lines.join('\n');
}
