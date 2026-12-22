// The line under the Chấm công / Tổng quan header when the newest attendance day is not today. Shops open every day
// (client, 20/12); a day without data (Tết, a holiday, a file not sent yet) just says "không có dữ liệu" — the app
// does not try to tell which. Attendance arrives as files after the day ends, so the newest day is often yesterday.
import dayjs from 'dayjs';

const dm = (d: dayjs.Dayjs) => d.format('DD/MM');
const dmy = (d: dayjs.Dayjs) => d.format('DD/MM/YYYY');

/**
 * null when the newest day is today. Otherwise:
 * - only today is open → "Hôm nay 20/12 chưa có dữ liệu chấm công — đang xem 19/12, ngày mới nhất."
 * - past days without data → "20/12/2026 không có dữ liệu chấm công — …" (one day) or "20/12–21/12 không có …" (several)
 * closedReason (Lịch nghỉ chi nhánh): when every one of those days is a whole-company closure with the same reason,
 * say so instead: "20/12–21/12: cả công ty nghỉ (Tết) — …". Mixed days keep the plain wording.
 */
export function attendanceNote(lastDate: string, today: string, closedReason?: (date: string) => string | null): string | null {
  const last = dayjs(lastDate);
  const now = dayjs(today);
  if (!last.isBefore(now, 'day')) return null;
  const tail = `đang xem ${dm(last)}, ngày mới nhất.`;
  const from = last.add(1, 'day');
  const to = now.subtract(1, 'day');
  const onlyToday = from.isAfter(to, 'day');
  const gapEnd = onlyToday ? now : to;
  const reason = closedReason ? sameReason(from, gapEnd, closedReason) : null;
  if (reason) {
    const when = onlyToday ? `Hôm nay ${dm(now)}` : from.isSame(gapEnd, 'day') ? dmy(from) : `${dm(from)}–${dm(gapEnd)}`;
    return `${when}: cả công ty nghỉ (${reason}) — ${tail}`;
  }
  if (onlyToday) return `Hôm nay ${dm(now)} chưa có dữ liệu chấm công — ${tail}`;
  if (from.isSame(to, 'day')) return `${dmy(from)} không có dữ liệu chấm công — ${tail}`;
  return `${dm(from)}–${dm(to)} không có dữ liệu chấm công — ${tail}`;
}

/** The reason when every day from..to has the same whole-company closure reason, else null. */
function sameReason(from: dayjs.Dayjs, to: dayjs.Dayjs, closedReason: (date: string) => string | null): string | null {
  let reason: string | null = null;
  for (let d = from; !d.isAfter(to, 'day'); d = d.add(1, 'day')) {
    const r = closedReason(d.format('YYYY-MM-DD'));
    if (!r || (reason !== null && r !== reason)) return null;
    reason = r;
  }
  return reason;
}
