// Nhóm Telegram on Kết nối phần mềm: the calls and the words. One group per branch, the photos come from there.
import dayjs from 'dayjs';
import { api } from '../api';

/** ok = admin, member = without admin rights, out = removed. */
export type Bot = 'ok' | 'member' | 'out';
export type Group = { id: number; title: string; bot: Bot };
export type GroupBranch = { id: number; code: string; name: string; group: Group | null; today: number; waiting: number; lastAt: string | null };
export type Reading = { on: false } | { on: true; running: boolean; problem: string | null; waiting: number; failed: number; unsure: unknown[]; spentUsd: number; limitUsd: number };
export type Groups = { configured: boolean; botName: string | null; problem: string | null; reading: Reading; fresh: Group[]; branches: GroupBranch[] };

export const loadGroups = () => api<Groups>('/telegram/groups');
export const linkGroup = (id: number, branchId: number | null) => api(`/telegram/groups/${id}`, { method: 'PUT', json: { branchId } });

export type State = { look: 'ok' | 'wait' | 'bad'; text: string };
export function stateOf(b: GroupBranch): State {
  if (!b.group) return { look: 'wait', text: 'Chưa có nhóm' };
  if (b.group.bot === 'out') return { look: 'bad', text: 'Bot bị xóa khỏi nhóm' };
  if (b.group.bot === 'member') return { look: 'bad', text: 'Bot chưa có quyền quản trị' };
  return b.today ? { look: 'ok', text: 'Đang nhận' } : { look: 'wait', text: 'Hôm nay chưa gửi' };
}

/** What to do in Telegram. null = nothing. */
export function fixText(bot: Bot): string | null {
  if (bot === 'out') return 'Thêm bot lại vào nhóm và đặt làm quản trị viên.';
  return bot === 'member' ? 'Trong nhóm, đặt bot làm quản trị viên. Chưa có quyền này thì bot có thể không thấy ảnh.' : null;
}

/** Today only the hour, else the day. */
export const lastText = (at: string | null, now = dayjs()) => (at ? dayjs(at).format(dayjs(at).isSame(now, 'day') ? 'HH:mm' : 'DD/MM') : '–');

const usd = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
export function readingText(r: Reading): string {
  if (!r.on) return 'Phần đọc ảnh đang tắt. Ảnh vẫn được giữ lại.';
  const now = r.running ? '' : r.waiting ? `${r.waiting} ảnh chờ đọc. ` : 'Không còn ảnh chờ đọc. '; // while it reads, the progress says it
  return `${now}Tự đọc lúc 22:00 và 7:00. Tiền đọc ảnh tháng này: khoảng ${usd(r.spentUsd)} / ${usd(r.limitUsd)} USD.`;
}

/** What "Đọc ngay" was asked for: one branch or all (null), how many photos waited then, and how many could not be read before. */
export type Run = { branchId: number | null; total: number; failed: number; /** How it ended. Photos that come later do not change it. */ end?: { left: number; failed: number } };
export type Progress = { done: number; total: number; text: string };
/** `left` = photos that still wait. More can come in while it reads. */
export function progressOf(run: Run, left: number, running: boolean, failed: number): Progress {
  if (run.end) ({ left, failed } = run.end);
  const total = Math.max(run.total, left);
  const done = total - left;
  const bad = Math.min(Math.max(failed - run.failed, 0), done);
  const lost = bad ? ` ${bad} ảnh không đọc được.` : '';
  if (running) return { done, total, text: left ? `Đang đọc ảnh, xong ${done}/${total}.${lost}` : `Đã đọc ${total} ảnh, đang so khớp với sổ thu.${lost}` };
  return { done, total, text: left ? `Dừng ở ${done}/${total} ảnh.${lost}` : bad ? `Xong ${total} ảnh.${lost}` : `Đã đọc xong ${total} ảnh.` };
}
