// Days off come from the API (/dashboard/meta → daysOff, 0 = Sunday): the summary skips them, so the web must
// not call them "missing". Attendance arrives as files after the day ends, so the newest day is often before today.
import dayjs from 'dayjs';

export const WEEKDAY = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const dm = (d: dayjs.Dayjs) => d.format('DD/MM');
/** "20/12 (Chủ nhật)" */
export const dayName = (date: string | dayjs.Dayjs) => `${dm(dayjs(date))} (${WEEKDAY[dayjs(date).day()]})`;

export const isDayOff = (date: string | dayjs.Dayjs, daysOff: number[] = []) => daysOff.includes(dayjs(date).day());

/** Names the days off for a footer: "Chủ nhật". */
export const daysOffLabel = (daysOff: number[] = []) => daysOff.map((d) => WEEKDAY[d]).join(', ');

export type HeaderNote = { tone: 'warning' | 'info'; text: string; upload: boolean };

/**
 * The line under the Chấm công / Tổng quan header. null when the newest day is today.
 * - past working days with no file → warning (something is late)
 * - today is a day off → info, no upload link
 * - today is a working day with no file yet → info (files usually come after closing time)
 */
export function attendanceNote(lastDate: string, today: string, daysOff: number[] = []): HeaderNote | null {
  const last = dayjs(lastDate);
  const now = dayjs(today);
  if (!last.isBefore(now, 'day')) return null;
  const missing: dayjs.Dayjs[] = [];
  for (let d = last.add(1, 'day'); d.isBefore(now, 'day'); d = d.add(1, 'day')) if (!isDayOff(d, daysOff)) missing.push(d);
  const newest = `${dm(last)} là ngày mới nhất đã tải.`;
  if (missing.length === 1) return { tone: 'warning', upload: true, text: `Chưa có file chấm công ngày ${dayName(missing[0])} — ${newest}` };
  if (missing.length > 1)
    return {
      tone: 'warning',
      upload: true,
      text: `Chưa có file chấm công ${missing.length} ngày làm việc (${dm(missing[0])}–${dm(missing.at(-1)!)}) — ${newest}`,
    };
  if (isDayOff(now, daysOff))
    return { tone: 'info', upload: false, text: `Hôm nay ${dayName(now)} là ngày nghỉ — đang xem ${dm(last)}, ngày làm việc gần nhất.` };
  return { tone: 'info', upload: true, text: `Hôm nay ${dm(now)} chưa có file chấm công (thường tải sau giờ tan ca) — ${newest}` };
}
