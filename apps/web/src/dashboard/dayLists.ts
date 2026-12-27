// Rules behind the lists on Chấm công: who is behind each number, which branch comes first, and links into the page.
// The filters use the same meaning as the daily summary (apps/api/src/summary/daily.sql.ts), so a list always has
// as many people as its number says.
import type { StatusKey } from '../charts/palette';
import type { BranchDay, Meta } from './attendanceDay';

export type Person = {
  staffId: number;
  code: string;
  name: string;
  branchCode: string;
  status: StatusKey;
  firstIn: string | null;
  lastOut: string | null;
  lateMin: number;
  earlyMin: number;
  missingOut: boolean;
};

export const PEOPLE_FILTERS = [
  { key: 'all', label: 'Tất cả', test: () => true },
  { key: 'absent', label: 'Vắng', test: (p: Person) => p.status === 'absent' },
  { key: 'late', label: 'Trễ', test: (p: Person) => p.status === 'late' },
  { key: 'early', label: 'Về sớm', test: (p: Person) => p.earlyMin > 0 },
  { key: 'missingOut', label: 'Không chấm ra', test: (p: Person) => p.missingOut },
  { key: 'on_time', label: 'Đúng giờ', test: (p: Person) => p.status === 'on_time' },
  { key: 'present', label: 'Có mặt', test: (p: Person) => p.status === 'on_time' || p.status === 'late' },
  { key: 'off', label: 'Nghỉ', test: (p: Person) => p.status === 'off' },
] as const;
export type PeopleFilter = (typeof PEOPLE_FILTERS)[number]['key'];

const isFilter = (v: string | null): v is PeopleFilter => PEOPLE_FILTERS.some((f) => f.key === v);

export function filterPeople(people: Person[], key: PeopleFilter): Person[] {
  return people.filter(PEOPLE_FILTERS.find((f) => f.key === key)!.test);
}

/** The buttons over a list: only the ones that lead to somebody, and the one chosen (a link may ask for an empty one). None when they would all show the same people. */
export function filtersFor(people: Person[], chosen: PeopleFilter): { key: PeopleFilter; label: string; count: number }[] {
  const some = PEOPLE_FILTERS.map(({ key, label }) => ({ key, label, count: filterPeople(people, key).length })).filter((f) => f.key === 'all' || f.key === chosen || (f.count > 0 && f.key !== 'present'));
  return chosen === 'all' && some.every((f) => f.count === people.length) ? [] : some;
}

/** Who needs a look first: absent, the latest, who left early, no time out. Then on time, days off last. */
export function troubleFirst(people: Person[]): Person[] {
  const group = (p: Person) => (p.status === 'absent' ? 0 : p.status === 'late' ? 1 : p.earlyMin > 0 ? 2 : p.missingOut ? 3 : p.status === 'off' ? 5 : 4);
  return [...people].sort((a, b) => group(a) - group(b) || b.lateMin - a.lateMin || b.earlyMin - a.earlyMin);
}

/** The day of one person: `times` under the name, `what` at the right. */
export function dayOf(p: Person): { times: string; what: string[] } {
  const late = p.lateMin > 0 && p.status === 'late' ? [`Trễ ${p.lateMin} phút`] : [];
  const early = p.earlyMin > 0 ? [`Về sớm ${p.earlyMin} phút`] : [];
  if (p.status === 'absent') return { times: 'không chấm công', what: ['Vắng'] };
  if (p.status === 'off') return { times: 'nghỉ theo bảng công', what: ['Nghỉ'] };
  // The bảng công only says that they came: nobody can call that "on time".
  if (!p.firstIn && !p.lastOut) return { times: 'không có giờ chấm', what: ['Có đi làm'] };
  const out = p.missingOut ? 'không chấm ra' : p.lastOut ? `ra ${p.lastOut}` : '';
  const what = [...late, ...early];
  return { times: [p.firstIn ? `vào ${p.firstIn}` : 'không chấm vào', out].filter(Boolean).join(', '), what: what.length ? what : [p.status === 'late' ? 'Trễ' : 'Đúng giờ'] };
}

const noData = (b: BranchDay) => b.sourceStatus === 'missing' && b.staffTotal > 0;

/** Branches that need a look first: no data, then most late + absent, then early / no check-out, then code. Closed last. */
export function problemsFirst(branches: BranchDay[]): BranchDay[] {
  const group = (b: BranchDay) => (noData(b) ? 0 : b.sourceStatus === 'closed' ? 2 : 1);
  return [...branches].sort(
    (a, b) =>
      group(a) - group(b) ||
      b.late + b.absent - (a.late + a.absent) ||
      b.early + b.missingOut - (a.early + a.missingOut) ||
      a.code.localeCompare(b.code),
  );
}

export type AttendanceLink = { date?: string; list?: PeopleFilter; branchId?: number; /** YYYY-MM: the report of that month. */ month?: string };

/** `#/attendance?date=2026-12-21`, `?list=absent`, `?branch=3` or `?month=2026-10`. Anything not understood is left out. */
export function readAttendanceLink(hash: string): AttendanceLink {
  const q = new URLSearchParams(hash.split('?')[1] ?? '');
  const out: AttendanceLink = {};
  const date = q.get('date');
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) out.date = date;
  const list = q.get('list');
  if (isFilter(list)) out.list = list;
  const branch = Number(q.get('branch'));
  if (Number.isInteger(branch) && branch > 0) out.branchId = branch;
  const month = q.get('month');
  if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) out.month = month;
  return out;
}

/** The asked day when the data covers it, else the newest day. */
export function dayInRange(date: string | undefined, meta: NonNullable<Meta>): string {
  return date && date >= meta.firstDate && date <= meta.lastDate ? date : meta.lastDate;
}
