// Whose pay the page shows: the whole company, one brand or one branch. The list, the sums, Excel, the payslips and "Tạm ứng, thưởng" all follow it.
import { brandOf } from '../sales/sales';
import { addressOf } from '../text';

export type Branch = { id: number; code: string; name: string };
export type Scope = {
  value: string;
  /** In the list of choices. */
  label: string;
  /** In a sentence or a title: the street of a branch, the name of a brand. */
  words: string;
  /** In the Excel file, and at the end of the names of files. */
  sheet: string; file: string;
  /** null = everybody. */
  ids: Set<number> | null;
};

export const ALL: Scope = { value: 'all', label: 'Tất cả chi nhánh', words: 'Tất cả chi nhánh', sheet: 'tất cả chi nhánh', file: '', ids: null };

/** Everybody, then the brands with more than one branch, then the branches. With one brand its choice would be the same as "all". */
export function scopesOf(branches: Branch[]): Scope[] {
  const brands = [...new Set(branches.map((b) => brandOf(b.name)))];
  const groups = brands.length < 2 ? [] : brands.map((name) => ({ name, of: branches.filter((b) => brandOf(b.name) === name) })).filter((g) => g.of.length > 1);
  return [
    ALL,
    ...groups.map(({ name, of }) => ({ value: `brand:${name}`, label: `${name} (${of.length} chi nhánh)`, words: name, sheet: name, file: fileName(name), ids: new Set(of.map((b) => b.id)) })),
    ...branches.map((b) => ({ value: String(b.id), label: `${b.code} – ${addressOf(b.name)}`, words: addressOf(b.name), sheet: `${b.code} ${b.name}`, file: b.code, ids: new Set([b.id]) })),
  ];
}
const fileName = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** "CHT" in the client's file. Only on the screen: what is saved, the Excel file and the payslips keep it. */
export const jobOf = (title: string) => (/^cht$/i.test(title.trim()) ? 'Cửa hàng trưởng' : title);
