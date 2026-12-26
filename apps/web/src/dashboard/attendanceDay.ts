// One day of attendance as both Tổng quan (company) and Chấm công show it: the same requests and the same
// "Cần chú ý" rules, so the two pages can never disagree.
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
  openErrors: number;
  lastUpload: string | null; // when the newest file came in
};

export type Attention = {
  key: string;
  tag: string;
  text: string;
  staff?: { id: number; label: string }; // shown as a link before the text
  toErrors?: boolean; // ends with a "Xem" link to Cần xử lý
  open?: () => void; // ends with a "Xem" link that runs this
};

export const D = 'YYYY-MM-DD';
export const brandQuery = (brand: string | null) => (brand ? `&brand=${encodeURIComponent(brand)}` : '');
export const ATTENTION_LATE_DAYS = 3; // late this many times in the last 7 days → "Cần chú ý"

/** `brand`: only the 14-day numbers are limited by it; the other lists carry their branch and are filtered on the page. */
export async function loadAttendanceDay(date: string, brand: string | null = null): Promise<AttendanceDay> {
  const d = dayjs(date);
  const [days14, branches, late, files, waiting] = await Promise.all([
    api<DayRow[]>(`/dashboard/days?from=${d.subtract(13, 'day').format(D)}&to=${date}${brandQuery(brand)}`),
    api<BranchDay[]>(`/dashboard/branches?date=${date}`),
    api<TopLate[]>(`/dashboard/top-late?from=${d.subtract(6, 'day').format(D)}&to=${date}&limit=50`),
    api<FileRow[]>('/uploads'),
    api<{ rows: number }>('/errors/counts'), // counted over all files; the list above holds only the newest 200
  ]);
  return {
    days14,
    branches,
    late7: late.filter((t) => t.lateDays >= ATTENTION_LATE_DAYS),
    openErrors: waiting.rows,
    lastUpload: files.reduce<string | null>((a, f) => (a === null || f.uploadedAt > a ? f.uploadedAt : a), null),
  };
}

/**
 * "Cần chú ý": branches that sent nothing, closed branches or days off where people punched anyway, people often late,
 * error rows waiting. Most urgent first. Closed branches are never "chưa gửi".
 */
export function buildAttention(day: Pick<AttendanceDay, 'branches' | 'late7' | 'openErrors'>): Attention[] {
  return [
    ...day.branches
      .filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0)
      .map((b) => ({ key: `b${b.branchId}`, tag: 'Chưa gửi', text: `${b.code} ${b.name.split(' · ').at(-1)}: chưa có dữ liệu chấm công` })),
    ...day.branches
      .filter((b) => b.sourceStatus === 'closed' && b.closedPunchStaff > 0)
      .map((b) => ({
        key: `c${b.branchId}`,
        tag: 'Ngày nghỉ',
        text: `${b.code} ${b.name.split(' · ').at(-1)}: đang đặt nghỉ (${b.closedReason ?? ''}) nhưng có ${b.closedPunchStaff} người chấm công`,
      })),
    ...day.branches
      .filter((b) => b.sourceStatus === 'received' && b.offPunched > 0)
      .map((b) => ({ key: `o${b.branchId}`, tag: 'Ngày nghỉ', text: `${b.code} ${b.name.split(' · ').at(-1)}: ${b.offPunched} người ghi nghỉ trong bảng công nhưng có chấm công, đang tính là đi làm` })),
    ...day.late7.map((t) => ({
      key: `s${t.staffId}`,
      tag: `Trễ ${t.lateDays} lần`,
      staff: { id: t.staffId, label: t.name },
      text: `, ${t.branchCode} ${t.branchName.split(' · ').at(-1)}: tổng ${t.lateMin} phút trong 7 ngày`,
    })),
    ...(day.openErrors > 0 ? [{ key: 'err', tag: 'Cần xử lý', text: `${day.openErrors} dòng chấm công hệ thống chưa hiểu`, toErrors: true }] : []),
  ];
}
