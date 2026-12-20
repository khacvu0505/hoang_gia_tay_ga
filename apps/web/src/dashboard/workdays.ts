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
 */
export function attendanceNote(lastDate: string, today: string): string | null {
  const last = dayjs(lastDate);
  const now = dayjs(today);
  if (!last.isBefore(now, 'day')) return null;
  const tail = `đang xem ${dm(last)}, ngày mới nhất.`;
  const from = last.add(1, 'day');
  const to = now.subtract(1, 'day');
  if (from.isAfter(to, 'day')) return `Hôm nay ${dm(now)} chưa có dữ liệu chấm công — ${tail}`;
  if (from.isSame(to, 'day')) return `${dmy(from)} không có dữ liệu chấm công — ${tail}`;
  return `${dm(from)}–${dm(to)} không có dữ liệu chấm công — ${tail}`;
}
