// Rules behind the lists on Chấm công: who is behind each card, which branch comes first, and links into the page.
// The filters use the same meaning as the daily summary (apps/api/src/summary/daily.sql.ts), so a list always has
// as many people as its card says.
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
  { key: 'present', label: 'Có mặt', test: (p: Person) => p.status !== 'absent' },
  { key: 'on_time', label: 'Đúng giờ', test: (p: Person) => p.status === 'on_time' },
  { key: 'late', label: 'Trễ', test: (p: Person) => p.status === 'late' },
  { key: 'absent', label: 'Vắng', test: (p: Person) => p.status === 'absent' },
  { key: 'early', label: 'Về sớm', test: (p: Person) => p.earlyMin > 0 },
  { key: 'missingOut', label: 'Thiếu giờ ra', test: (p: Person) => p.missingOut },
] as const;
export type PeopleFilter = (typeof PEOPLE_FILTERS)[number]['key'];

const isFilter = (v: string | null): v is PeopleFilter => PEOPLE_FILTERS.some((f) => f.key === v);

export function filterPeople(people: Person[], key: PeopleFilter): Person[] {
  return people.filter(PEOPLE_FILTERS.find((f) => f.key === key)!.test);
}

/** The list a card opens. Cards that are not about people (chưa gửi, lỗi dữ liệu) are not here. */
export const CARD_LIST: Partial<Record<string, PeopleFilter>> = {
  present: 'present',
  late: 'late',
  absent: 'absent',
  early: 'early',
  missingOut: 'missingOut',
  onTimeRate: 'late', // the people who bring the rate down
  avgLateMin: 'late',
};

const noData = (b: BranchDay) => b.sourceStatus === 'missing' && b.staffTotal > 0;

export function hasProblem(b: BranchDay): boolean {
  return noData(b) || b.closedPunchStaff > 0 || b.late + b.absent + b.early + b.missingOut > 0;
}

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

export type AttendanceLink = { date?: string; list?: PeopleFilter; branchId?: number };

/** `#/attendance?date=2026-12-21`, `?list=absent` or `?branch=3`. Anything not understood is left out. */
export function readAttendanceLink(hash: string): AttendanceLink {
  const q = new URLSearchParams(hash.split('?')[1] ?? '');
  const out: AttendanceLink = {};
  const date = q.get('date');
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) out.date = date;
  const list = q.get('list');
  if (isFilter(list)) out.list = list;
  const branch = Number(q.get('branch'));
  if (Number.isInteger(branch) && branch > 0) out.branchId = branch;
  return out;
}

/** The asked day when the data covers it, else the newest day. */
export function dayInRange(date: string | undefined, meta: NonNullable<Meta>): string {
  return date && date >= meta.firstDate && date <= meta.lastDate ? date : meta.lastDate;
}
