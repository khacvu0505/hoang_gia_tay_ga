// Who is logged in, what they may open, and the account calls.
import { createContext, useContext } from 'react';
import { api } from '../api';

export type Role = 'owner' | 'manager';
export type Me = { id: number; name: string; login: string; role: Role; branch: { id: number; code: string; name: string } | null };
export type User = { id: number; login: string; name: string; role: Role; locked: boolean; branch: Me['branch'] };
export type UserBody = { name: string; role: Role; branchId: number | null };
/** A password is shown once, right after it was made. */
export type NewPassword = { id: number; login: string; password: string };

export const ROLE_LABEL: Record<Role, string> = { owner: 'Chủ công ty', manager: 'Trưởng cửa hàng' };
/** What a trưởng cửa hàng can open; the first one is where they start. The API checks this too. */
export const MANAGER_PAGES: readonly string[] = ['upload', 'errors', 'ledger', 'attendance'];
export const mayOpen = (role: Role, page: string) => role === 'owner' || MANAGER_PAGES.includes(page);

export const loadMe = () => api<Me>('/auth/me');
export const login = (json: { login: string; password: string }) => api<Me>('/auth/login', { method: 'POST', json });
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
