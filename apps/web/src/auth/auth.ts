// Who is logged in, what they may open, and the account calls.
import { createContext, useContext } from 'react';
import { api, ApiError } from '../api';

export type Role = 'owner' | 'accountant';
export type Me = { id: number; name: string; login: string; role: Role };
export type User = { id: number; login: string; name: string; role: Role; locked: boolean };
export type UserBody = { name: string; role: Role };
/** A password is shown once, right after it was made. */
export type NewPassword = { id: number; login: string; password: string };

export const ROLE_LABEL: Record<Role, string> = { owner: 'Chủ công ty', accountant: 'Kế toán' };
/** What a kế toán can open, for every branch; the first one is where they start. Menu, search and links all follow this list. The API checks it too. */
export const ACCOUNTANT_PAGES: readonly string[] = ['overview', 'attendance', 'payroll', 'sales', 'customers', 'upload', 'ledger', 'messages', 'catalog', 'closures'];
export const mayOpen = (role: Role, page: string) => role === 'owner' || ACCOUNTANT_PAGES.includes(page);

export const loadMe = () => api<Me>('/auth/me');
export const login = (json: { login: string; password: string }) => api<Me>('/auth/login', { method: 'POST', json });
/** ?dev=true shows the login page on the demo link. Not a key: a password is still needed. */
export const wantsLogin = (search: string) => new URLSearchParams(search).get('dev') === 'true';
/** Who is in: from the cookie, else the demo account if this server has one (DEMO_LOGIN), else nobody. */
export async function enter(search: string): Promise<Me | null> {
  if (wantsLogin(search)) return null;
  try {
    return await loadMe();
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) throw e;
  }
  try {
    return await api<Me>('/auth/demo', { method: 'POST' });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}
export const logout = () => api('/auth/logout', { method: 'POST' });
export const changePassword = (json: { oldPassword: string; newPassword: string }) => api('/auth/password', { method: 'POST', json });

export const loadUsers = () => api<User[]>('/users');
export const createUser = (json: UserBody & { login: string }) => api<NewPassword>('/users', { method: 'POST', json });
export const updateUser = (id: number, json: UserBody) => api(`/users/${id}`, { method: 'PUT', json });
export const resetPassword = (id: number) => api<NewPassword>(`/users/${id}/password`, { method: 'POST' });
export const lockUser = (id: number, locked: boolean) => api(`/users/${id}/lock`, { method: 'POST', json: { locked } });

export const MeCtx = createContext<Me | null>(null);
/** The logged-in person. Only used inside the app, which is not shown before login. */
export function useMe(): Me {
  const me = useContext(MeCtx);
  if (!me) throw new Error('useMe outside the logged-in app');
  return me;
}
