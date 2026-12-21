// Lịch nghỉ chi nhánh: the days a branch (or every branch) is closed. Stored in the API (core.branch_closure);
// saving one rebuilds the attendance summary for its days.
import { api } from '../api';

export type Closure = {
  id: number;
  branchId: number | null; // null = every branch
  branch: { code: string; name: string } | null;
  dateFrom: string; // YYYY-MM-DD, inclusive
  dateTo: string;
  reason: string;
};
export type Rebuilt = { from: string; to: string; staffDays: number; branchDays: number } | null;

export const MAX_REASON = 100;
export const REASON_SUGGESTIONS = ['Tết', 'Nghỉ lễ', 'Đi du lịch', 'Sửa cửa hàng'];

export const loadClosures = () => api<Closure[]>('/closures');

export const createClosure = (body: { branchIds: number[] | null; dateFrom: string; dateTo: string; reason: string }) =>
  api<{ ids: number[]; rebuilt: Rebuilt }>('/closures', { method: 'POST', json: body });

export const updateClosure = (id: number, body: { branchId: number | null; dateFrom: string; dateTo: string; reason: string }) =>
  api<{ id: number; rebuilt: Rebuilt }>(`/closures/${id}`, { method: 'PUT', json: body });

export const deleteClosure = (id: number) => api<{ id: number; rebuilt: Rebuilt }>(`/closures/${id}`, { method: 'DELETE' });

/** Reason when the whole company is closed that day (a closure for every branch), else null. */
export function companyClosedReason(closures: Closure[], date: string): string | null {
  return closures.find((c) => c.branchId === null && c.dateFrom <= date && date <= c.dateTo)?.reason ?? null;
}

/** Number of days, both ends included. */
export function dayCount(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/** "upcoming" = not over yet (ends today or later), "past" = over. */
export function isPast(c: Closure, today: string): boolean {
  return c.dateTo < today;
}
