// One day of attendance as both Tổng quan (company) and Chấm công show it: the same requests and the same
// "Cần chú ý" rules, so the two pages can never disagree.
import dayjs from 'dayjs';
import { api } from '../api';
import type { DayRow } from './kpis';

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
};
export type TopLate = { staffId: number; code: string; name: string; branchCode: string; branchName: string; lateDays: number; lateMin: number };
type FileRow = { uploadedAt: string; errorsOpen: number };

export type AttendanceDay = {
  days14: DayRow[]; // the chosen day and the 13 before (cards read the chosen day; they show no ▲/▼ vs the day before)
  branches: BranchDay[];
  late7: TopLate[]; // late at least ATTENTION_LATE_DAYS times in the 7 days ending on the chosen day
  openErrors: number;
  lastUpload: string | null; // when the newest file came in
};

export type Attention = {
  key: string;
  tag: string;
  text: string;
  staff?: { id: number; label: string }; // shown as a link before the text
  toErrors?: boolean; // ends with a "Xem" link to Cần xử lý
  tagColor?: string; // default 'warning'; sales sketch items use 'processing' (sample numbers)
  open?: () => void; // ends with a "Xem" link that runs this
};

export const D = 'YYYY-MM-DD';
export const ATTENTION_LATE_DAYS = 3; // late this many times in the last 7 days → "Cần chú ý"

export async function loadAttendanceDay(date: string): Promise<AttendanceDay> {
  const d = dayjs(date);
  const [days14, branches, late, files] = await Promise.all([
    api<DayRow[]>(`/dashboard/days?from=${d.subtract(13, 'day').format(D)}&to=${date}`),
    api<BranchDay[]>(`/dashboard/branches?date=${date}`),
    api<TopLate[]>(`/dashboard/top-late?from=${d.subtract(6, 'day').format(D)}&to=${date}&limit=50`),
    api<FileRow[]>('/uploads'),
  ]);
  return {
    days14,
    branches,
    late7: late.filter((t) => t.lateDays >= ATTENTION_LATE_DAYS),
    openErrors: files.reduce((a, f) => a + f.errorsOpen, 0),
    lastUpload: files.reduce<string | null>((a, f) => (a === null || f.uploadedAt > a ? f.uploadedAt : a), null),
  };
}

/** The chosen day's row and the working day before it (skips days off: they have no row). */
export function todayAndPrev(days14: DayRow[], date: string | null) {
  const today = days14.find((d) => d.date === date) ?? null;
  const prev = today ? ([...days14].reverse().find((d) => d.date < today.date) ?? null) : null;
  return { today, prev };
}

/**
 * "Cần chú ý": branches that sent nothing, closed branches where people punched anyway, people often late,
 * error rows waiting. Most urgent first. Closed branches are never "chưa gửi".
 */
export function buildAttention(day: Pick<AttendanceDay, 'branches' | 'late7' | 'openErrors'>): Attention[] {
  return [
    ...day.branches
      .filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0)
      .map((b) => ({ key: `b${b.branchId}`, tag: 'Chưa gửi', text: `${b.code} – ${b.name}: chưa có dữ liệu chấm công` })),
    ...day.branches
      .filter((b) => b.sourceStatus === 'closed' && b.closedPunchStaff > 0)
      .map((b) => ({
        key: `c${b.branchId}`,
        tag: 'Ngày nghỉ',
        text: `${b.code} – ${b.name}: đang đặt nghỉ (${b.closedReason ?? ''}) nhưng có ${b.closedPunchStaff} người chấm công`,
      })),
    ...day.late7.map((t) => ({
      key: `s${t.staffId}`,
      tag: `Trễ ${t.lateDays} lần`,
      staff: { id: t.staffId, label: `${t.code} ${t.name}` },
      text: ` (${t.branchCode} · ${t.branchName}): ${t.lateDays} lần trong 7 ngày, tổng ${t.lateMin} phút`,
    })),
    ...(day.openErrors > 0 ? [{ key: 'err', tag: 'Cần xử lý', text: `${day.openErrors} dòng chấm công hệ thống chưa hiểu`, toErrors: true }] : []),
  ];
}
