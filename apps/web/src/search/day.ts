// One day of one person: what it is now, and what "Sửa" sends.
import dayjs from 'dayjs';
import { api } from '../api';
import type { StatusKey } from '../charts/palette';

/** no_data: the branch has not sent its file, so nobody knows if the person came. */
export type Day = {
  date: string; status: StatusKey | 'no_data'; /** What the bảng công says of the day. */ mark: 'full' | 'half' | 'off' | null; /** Another branch, where they helped that day. */ at?: string | null;
  firstIn: string | null; lastOut: string | null; lateMin: number; earlyMin: number; missingOut: boolean;
  /** Own branch that day. */ home: string; /** Changed by hand. */ edited: boolean; /** The machine has no punch, and the branch has sent its day. */ canBeAbsent: boolean;
};
/** The list of days opens on the newest ones. */
export const NEWEST = 14;
export const newestFrom = (lastDate: string) => dayjs(lastDate).subtract(NEWEST - 1, 'day').format('YYYY-MM-DD');
/** The month to open so that this day is in the list; empty when it is among the newest days. */
export const monthToOpen = (date: string, lastDate: string) => (date >= newestFrom(lastDate) ? '' : date.slice(0, 7));

/** Where the person helped out in these days, the longest first; half a day counts 0,5, as in Bảng công tháng. */
export function awayOf(days: Day[]): { code: string; days: number; dates: string[] }[] {
  const by = new Map<string, { code: string; days: number; dates: string[] }>();
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!d.at || (d.status !== 'on_time' && d.status !== 'late')) continue;
    const x = by.get(d.at) ?? { code: d.at, days: 0, dates: [] };
    by.set(d.at, { ...x, days: x.days + (d.mark === 'half' ? 0.5 : 1), dates: [...x.dates, d.date] });
  }
  return [...by.values()].sort((a, b) => b.days - a.days);
}

export type Kind = 'full' | 'half' | 'off' | 'absent';
export type Typed = { kind: Kind | null; /** Code of the branch. */ branch: string; at: string | null };

export const KINDS: { value: Kind; label: string }[] = [{ value: 'full', label: 'Cả ngày' }, { value: 'half', label: 'Nửa ngày' }, { value: 'off', label: 'Nghỉ' }, { value: 'absent', label: 'Vắng' }];
/** Vắng is only there when the machine has nothing: a punch says that the person came. */
export const kindsOf = (d: Day) => KINDS.filter((k) => k.value !== 'absent' || d.canBeAbsent);

/** The form starts at what the day counts for now. Nobody knows → nothing is chosen. */
export function typedOf(d: Day): Typed {
  const kind: Kind | null = d.status === 'no_data' ? null : d.status === 'off' ? 'off' : d.status === 'absent' ? 'absent' : d.mark === 'half' ? 'half' : 'full';
  return { kind, branch: d.at ?? d.home, at: d.firstIn };
}

/** Is there something to save? A branch or an hour that the chosen kind does not use is no change. */
export function changed(d: Day, t: Typed): boolean {
  const was = typedOf(d);
  if (t.kind === null) return false;
  return t.kind !== was.kind || ((t.kind === 'full' || t.kind === 'half') && t.branch !== was.branch) || (t.kind === 'full' && t.at !== was.at);
}

export const saveDay = (staffId: number, date: string, t: { kind: Kind; branchId: number; at: string | null }) => api(`/staff/${staffId}/days/${date}`, { method: 'PUT', json: t });
export const undoDay = (staffId: number, date: string) => api(`/staff/${staffId}/days/${date}`, { method: 'DELETE' });
