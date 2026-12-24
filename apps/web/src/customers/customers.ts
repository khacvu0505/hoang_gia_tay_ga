// Khách hàng: the calls and small helpers. Money is in đồng.
import { api } from '../api';
import type { Bill } from '../ledger/ledger';

/** `bikes`: the type of each bike, in the same order as `plates`. No `id` and `phone`: visits without a phone, all of the one plate. */
export type CustomerRow = { id: number | null; phone: string | null; name: string | null; plates: string[]; bikes: (string | null)[]; visits: number; paid: number; lastVisit: string | null };
export type Visit = { id: number; date: string | null; branch: { code: string; name: string }; plate: string | null; bike: string | null; work: string | null; paid: number; photoId: number | null; bill: Bill | null };
/** `alsoAt`: other customers with a bike of the same plate digits; maybe the same bike, maybe not. No `id`: visits without a phone. */
export type Bike = { id: number; plate: string; bike: string | null; alsoAt: { id: number | null; phone: string | null; name: string | null; bike: string | null }[] };
export type Customer = { id: number | null; phone: string | null; name: string | null; vehicles: Bike[]; paid: number; visits: Visit[] };
export type NewCustomer = { phone: string; name?: string; plate?: string; bike?: string };

export const PAGE_SIZE = 20; // same as the API
export const loadCustomers = (q: string, page: number) => api<{ total: number; customers: CustomerRow[] }>(`/customers?q=${encodeURIComponent(q.slice(0, 100))}&page=${page}`);
/** Who is open, as in the address: "id=5", or "plate=30940" for the visits without a phone. */
export const linkOf = (id: number | null, plate: string | null | undefined) => (id !== null ? `id=${id}` : `plate=${plate ?? ''}`);
export function readLink(hash: string): string | null {
  const q = new URLSearchParams(hash.split('?')[1]);
  const [id, plate] = [q.get('id') ?? '', q.get('plate') ?? ''];
  return /^[1-9]\d*$/.test(id) ? `id=${id}` : /^\d{4,5}$/.test(plate) ? `plate=${plate}` : null;
}
export const loadCustomer = (link: string) => api<Customer>(`/customers/${link.replace(/^id=/, '').replace('plate=', 'plate/')}`);
export const createCustomer = (json: NewCustomer) => api<{ id: number; existed: boolean }>('/customers', { method: 'POST', json });
export const renameCustomer = (id: number, name: string) => api(`/customers/${id}`, { method: 'PUT', json: { name } });
export const addBike = (id: number, json: { plate: string; bike?: string }) => api(`/customers/${id}/bikes`, { method: 'POST', json });
export const deleteCustomer = (id: number) => api(`/customers/${id}`, { method: 'DELETE' });

export const digits = (s: unknown) => (typeof s === 'string' ? s.replace(/[\s.-]/g, '') : '');
export const isPhone = (s: unknown) => /^0[35789]\d{8}$/.test(digits(s));
export const isPlate = (s: unknown) => /^\d{4,5}$/.test(digits(s));
/** "0900000001" → "0900 000 001", easier to read aloud. */
export const phoneText = (p: string) => p.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
