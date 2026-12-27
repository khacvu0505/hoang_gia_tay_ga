// One day of attendance as both Tổng quan and Chấm công show it: the same requests, so the two pages can never disagree.
import dayjs from 'dayjs';
import { api } from '../api';

export type DayRow = {
  date: string;
  staffTotal: number;
  present: number;
  late: number;
  absent: number;
  early: number;
  missingOut: number;
  off: number; // on a day off (bảng công), not counted in staffTotal
  branchesMissing: number;
  branchesClosed: number; // Lịch nghỉ chi nhánh: closed that day, not counted in staffTotal
  avgLateMin: number | null;
};
export type Meta = { firstDate: string; lastDate: string } | null;
export type BranchDay = {
  branchId: number;
  code: string;
  name: string;
  staffTotal: number;
  present: number;
  late: number;
  absent: number;
  early: number;
  missingOut: number;
  sourceStatus: 'received' | 'missing' | 'closed'; // closed = Lịch nghỉ chi nhánh covers that day
  closedReason: string | null;
  closedPunchStaff: number; // closed, yet this many staff punched
  off: number; // on a day off (bảng công), not counted in staffTotal
  offPunched: number; // a day off in the bảng công, yet they punched: counted as present
};
export type TopLate = { staffId: number; code: string; name: string; branchCode: string; branchName: string; lateDays: number; lateMin: number };
type FileRow = { uploadedAt: string };

export type AttendanceDay = {
  days14: DayRow[]; // the chosen day and the 13 before
  branches: BranchDay[];
  late7: TopLate[]; // late at least ATTENTION_LATE_DAYS times in the 7 days ending on the chosen day
  lastUpload: string | null; // when the newest file came in
};

export const D = 'YYYY-MM-DD';
export const brandQuery = (brand: string | null) => (brand ? `&brand=${encodeURIComponent(brand)}` : '');
export const ATTENTION_LATE_DAYS = 3; // late this many times in the last 7 days → "Hay đi trễ"

/** `brand`: limits the 14 days and the people often late. The branches stay all of them: the page filters them, and the search finds every one. */
export async function loadAttendanceDay(date: string, brand: string | null = null): Promise<AttendanceDay> {
  const d = dayjs(date);
  const [days14, branches, late, files] = await Promise.all([
    api<DayRow[]>(`/dashboard/days?from=${d.subtract(13, 'day').format(D)}&to=${date}${brandQuery(brand)}`),
    api<BranchDay[]>(`/dashboard/branches?date=${date}`),
    api<TopLate[]>(`/dashboard/top-late?from=${d.subtract(6, 'day').format(D)}&to=${date}&limit=50${brandQuery(brand)}`),
    api<FileRow[]>('/uploads'),
  ]);
  return {
    days14,
    branches,
    late7: late.filter((t) => t.lateDays >= ATTENTION_LATE_DAYS),
    lastUpload: files.reduce<string | null>((a, f) => (a === null || f.uploadedAt > a ? f.uploadedAt : a), null),
  };
}
