// Chi nhánh, nhân sự: types, API calls and the small rules the page needs.
import { api } from '../api';
import { fold } from '../text';

export type CodeKind = 'staff' | 'branch';
export type OtherCode = { id: number; code: string };
export type Staff = {
  id: number;
  code: string;
  name: string;
  branch: { id: number; code: string; name: string }; // today
  next: { date: string; branch: { id: number; code: string; name: string } } | null; // a move that has not begun
  startDate: string | null; // YYYY-MM-DD; null = no limit
  endDate: string | null; // last working day, included
  aliases: OtherCode[];
  moves: { date: string; fromBranch: string }[]; // newest first
  canDelete: boolean;
};
export type Branch = {
  id: number;
  code: string;
  name: string;
  staffCount: number;
  lastDay: string | null;
  aliases: OtherCode[];
  canDelete: boolean;
};
export type Retry = { fixed: number; duplicates: number; stillBad: number; summary: { from: string; to: string } | { error: string } | null };
export type Rebuilt = { from: string; to: string } | { error: string } | null;

export type StaffBody = { name: string; branchId: number; startDate: string | null; endDate: string | null };

export const loadStaff = () => api<Staff[]>('/catalog/staff');
export const loadBranches = () => api<Branch[]>('/catalog/branches');
export const createStaff = (json: StaffBody & { code: string }) => api<{ id: number; retry: Retry; rebuilt: Rebuilt }>('/catalog/staff', { method: 'POST', json });
export const updateStaff = (id: number, json: StaffBody & { moveDate: string | null; code?: string }) => api<{ rebuilt: Rebuilt }>(`/catalog/staff/${id}`, { method: 'PUT', json });
export const deleteStaff = (id: number) => api<{ rebuilt: Rebuilt }>(`/catalog/staff/${id}`, { method: 'DELETE' });
/** Huỷ lịch chuyển: only before its day. */
export const cancelMove = (id: number) => api<{ rebuilt: Rebuilt }>(`/catalog/staff/${id}/move`, { method: 'DELETE' });
export const createBranch = (json: { code: string; name: string }) => api<{ id: number; retry: Retry }>('/catalog/branches', { method: 'POST', json });
export const renameBranch = (id: number, name: string) => api(`/catalog/branches/${id}`, { method: 'PUT', json: { name } });
export const deleteBranch = (id: number) => api(`/catalog/branches/${id}`, { method: 'DELETE' });
export const addOtherCode = (json: { kind: CodeKind; code: string; targetId: number }) => api<{ id: number; retry: Retry }>('/catalog/aliases', { method: 'POST', json });
export const deleteOtherCode = (id: number) => api(`/catalog/aliases/${id}`, { method: 'DELETE' });

/** Given by the app to someone without a code; the only codes that can be changed. */
export const isTempCode = (code: string) => /^TAM\d+$/.test(code);

export const fmt = (d: string) => d.split('-').reverse().join('/');

/** "Từ 25/12/2026 chuyển sang CN05", the same words everywhere. */
export const nextText = (n: { date: string; branch: { code: string } }) => `Từ ${fmt(n.date)} chuyển sang ${n.branch.code}`;

/** left = the last working day is over; soon = the first working day has not come yet. */
export function staffState(s: Pick<Staff, 'startDate' | 'endDate'>, today: string): 'working' | 'left' | 'soon' {
  if (s.endDate !== null && s.endDate < today) return 'left';
  return s.startDate !== null && s.startDate > today ? 'soon' : 'working';
}

export type StaffFilter = { text: string; branchId: number | null; show: 'working' | 'left' | 'all' };

/** Search covers name, code and other codes, without accents. Someone who starts later is listed with the working people. */
export function filterStaff(list: Staff[], f: StaffFilter, today: string): Staff[] {
  const q = fold(f.text);
  return list.filter(
    (s) =>
      (f.branchId === null || s.branch.id === f.branchId) &&
      (f.show === 'all' || (staffState(s, today) === 'left') === (f.show === 'left')) &&
      (!q || [s.name, s.code, ...s.aliases.map((a) => a.code)].some((t) => fold(t).includes(q))),
  );
}

/** What happened to the error rows that were waiting for a code. '' when none was waiting. */
export function retryText(r: Retry): string {
  const parts = [
    r.fixed && `${r.fixed} dòng đang chờ đã được nhận`,
    r.duplicates && `${r.duplicates} dòng đã có từ trước nên được bỏ qua`,
    r.stillBad && `${r.stillBad} dòng vẫn cần xử lý`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(', ')}.` : '';
}

/** The message of a summary that could not be recalculated after a saved change, else null. */
export function rebuildError(...results: (Rebuilt | Retry['summary'] | undefined)[]): string | null {
  for (const r of results) if (r && 'error' in r) return r.error;
  return null;
}
