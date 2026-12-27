// The quiet lines on top of Chấm công: what the numbers of the day leave out, and what waits for an answer. Nothing to say = no line.
import { dm } from '../sales/view';
import { addressOf } from '../text';
import type { BranchDay } from './attendanceDay';

/** `strong`: the part that stands out, `rest`: after it. `act`: where to settle it. */
export type DayNote = { key: 'missing' | 'closed' | 'off' | 'answers'; before?: string; strong: string; rest: string; act?: 'upload' | 'closures' | 'errors' };

const NAMES = 3;
const streets = (l: BranchDay[]) => {
  const all = l.map((b) => addressOf(b.name));
  if (all.length === 1) return all[0];
  return all.length > NAMES ? `${all.slice(0, NAMES).join(', ')} và ${all.length - NAMES} chi nhánh khác` : `${all.slice(0, -1).join(', ')} và ${all.at(-1)}`;
};
const add = (l: BranchDay[], k: 'closedPunchStaff' | 'offPunched') => l.reduce((a, b) => a + b[k], 0);

/** `answers`: questions waiting on the page Nhập chấm công, the same number as in the menu. */
export function dayNotes(branches: BranchDay[], date: string, answers: number): DayNote[] {
  const missing = branches.filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0);
  const closed = branches.filter((b) => b.sourceStatus === 'closed' && b.closedPunchStaff > 0);
  const off = branches.filter((b) => b.sourceStatus === 'received' && b.offPunched > 0);
  const out: DayNote[] = [];
  if (missing.length) out.push({ key: 'missing', strong: missing.length === branches.length ? 'Chưa chi nhánh nào' : streets(missing), rest: `${missing.length === branches.length ? '' : ' chưa'} gửi chấm công ngày ${dm(date)}${missing.length === branches.length ? '' : ', chưa tính vào số người đi làm'}.`, act: 'upload' });
  if (closed.length) out.push({ key: 'closed', strong: streets(closed), rest: ` đang đặt nghỉ ngày ${dm(date)} nhưng có ${add(closed, 'closedPunchStaff')} người chấm công.`, act: 'closures' });
  if (off.length) out.push({ key: 'off', strong: `${add(off, 'offPunched')} người`, rest: ` ở ${streets(off)} ghi nghỉ trong bảng công nhưng có chấm công, đang tính là đi làm.` });
  if (answers > 0) out.push({ key: 'answers', before: 'Còn ', strong: `${answers} câu cần trả lời`, rest: ' về các dòng chấm công chưa rõ.', act: 'errors' });
  return out;
}
