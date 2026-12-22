// The attendance message for the chủ công ty, as plain text for Zalo. Sent at the hours set on Thông báo. Same rules as "Cần chú ý" on the web
// (apps/web/src/dashboard/attendanceDay.ts); shorter, because it is read on a phone.
// No sales: those numbers are still samples until KiotViet is connected.

export const LATE_DAYS = 3; // late this many times in 7 days → named
const MAX_PEOPLE = 3;
const MAX_STORES = 5;

export type MorningInput = {
  date: string; // YYYY-MM-DD, the newest day with data: files come after the day ends, so this is rarely today
  day: { staffTotal: number; present: number; late: number; absent: number };
  branches: { code: string; name: string; staffTotal: number; sourceStatus: 'received' | 'missing' | 'closed'; closedPunchStaff: number }[];
  /** Late in the 7 days ending on `date`, most often first. */
  late7: { name: string; branchCode: string; lateDays: number }[];
  openErrors: number;
  /** Address of the web, when it is online. */
  link?: string;
};

export function morningText({ date, day, branches, late7, openErrors, link }: MorningInput): string {
  const [, m, d] = date.split('-');
  const closed = branches.filter((b) => b.sourceStatus === 'closed');
  const missing = branches.filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0);
  const received = branches.filter((b) => b.sourceStatus === 'received');
  const expected = received.length + missing.length;
  const often = late7.filter((p) => p.lateDays >= LATE_DAYS);

  const attention = [
    ...firstFew(missing, MAX_STORES, (b) => `${b.code} – ${b.name}: chưa gửi chấm công`, (n) => `và ${n} chi nhánh khác chưa gửi`),
    ...firstFew(
      closed.filter((b) => b.closedPunchStaff > 0),
      MAX_STORES,
      (b) => `${b.code} – ${b.name}: đang đặt nghỉ nhưng có ${b.closedPunchStaff} người chấm công`,
      (n) => `và ${n} chi nhánh nghỉ khác có người chấm công`,
    ),
    ...firstFew(often, MAX_PEOPLE, (p) => `${p.name} (${p.branchCode}): trễ ${p.lateDays} lần trong 7 ngày`, (n) => `và ${n} người khác trễ từ ${LATE_DAYS} lần`),
    ...(openErrors > 0 ? [`${openErrors} dòng chấm công cần xử lý`] : []),
  ];

  return [
    `[Hoàng Gia] Chấm công ngày ${d}/${m}`,
    '',
    ...(expected > 0
      ? [`Có mặt ${day.present}/${day.staffTotal} · Trễ ${day.late} · Vắng ${day.absent}`, `Đã gửi: ${missing.length === 0 ? 'đủ ' : ''}${received.length}/${expected} chi nhánh`]
      : []),
    ...(closed.length > 0 ? [`Nghỉ: ${closed.length} chi nhánh`] : []),
    '',
    ...(attention.length > 0 ? ['CẦN CHÚ Ý', ...attention.map((l) => `• ${l}`)] : ['Không có gì cần chú ý.']),
    ...(link ? ['', `Xem chi tiết: ${link}`] : []),
  ].join('\n');
}

/** The first `max` by name, the rest as a number. */
function firstFew<T>(list: T[], max: number, line: (x: T) => string, rest: (n: number) => string): string[] {
  const more = list.length - max;
  return [...list.slice(0, max).map(line), ...(more > 0 ? [rest(more)] : [])];
}
