// What can be sent to whom. Examples until the OA exists: then each one gets the template id that Zalo approved.
import type { Wait } from './due.js';

export type Group = 'repaired' | 'service' | 'away';
export type Template = { key: string; name: string; price: number };

/** The waits the page offers for each group, and its templates. Prices in đồng, before VAT (Zalo, read 28/12/2026). */
export const GROUPS: Record<Group, { waits: Wait[]; templates: Template[] }> = {
  repaired: { waits: [1, 2, 3].map((n) => ({ n, unit: 'day' })), templates: [{ key: 'thanks', name: 'Cảm ơn sau sửa xe', price: 300 }] },
  service: { waits: [2, 3, 4].map((n) => ({ n, unit: 'month' })), templates: [{ key: 'service', name: 'Nhắc bảo dưỡng định kỳ', price: 300 }] },
  away: { waits: [6, 9, 12].map((n) => ({ n, unit: 'month' })), templates: [{ key: 'voucher', name: 'Tặng mã giảm giá', price: 400 }] },
};

export const isGroup = (v: unknown): v is Group => typeof v === 'string' && Object.hasOwn(GROUPS, v);
export const templateOf = (key: string): Template => Object.values(GROUPS).flatMap((g) => g.templates).find((t) => t.key === key) ?? { key, name: key, price: 0 };
