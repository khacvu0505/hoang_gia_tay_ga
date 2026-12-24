// The words for the history of looking for photos on Google Drive.
import dayjs from 'dayjs';

export type Problem = { branch: string; file: string | null; why: string; away?: number };
export type Scan = { at: string; auto: boolean; missed: boolean; tries: number; added: number; problems: Problem[]; readProblem: string | null };

/** 'error' = photos may be missing, 'ok' = nothing to do. */
export function scanResult(s: Scan): { state: 'ok' | 'error'; text: string } {
  if (s.missed) return { state: 'error', text: 'Không chạy' };
  const got = s.added ? `Thêm ${s.added} ảnh` : 'Không có ảnh mới';
  const away = s.problems.filter((p) => p.away !== undefined).length;
  if (away) return { state: 'error', text: `Lỗi ${away} chi nhánh${s.added ? `, các chi nhánh khác thêm ${s.added} ảnh` : ''}` };
  if (s.readProblem) return { state: 'error', text: `${got}, nhưng chưa đọc hết` };
  return { state: 'ok', text: got };
}

/** The reasons under it. Branches with the same reason share a line: without network that is all of them. */
export function scanReasons(s: Scan): string[] {
  if (s.missed) return ['Có thể lúc đó máy chủ đang tắt.'];
  const same = new Map<string, Set<string>>();
  for (const p of s.problems) {
    const why = p.file === null ? p.why : `${p.file}: ${p.why}`;
    same.set(why, (same.get(why) ?? new Set()).add(p.branch));
  }
  const lines = [...same].map(([why, codes]) => `${[...codes].join(', ')}: ${why}`);
  if (s.readProblem) lines.push(`Đọc ảnh: ${s.readProblem}`);
  if (s.tries > 1 && s.problems.some((p) => p.away !== undefined)) lines.push('Đã tự thử lại 1 lần, vẫn lỗi.');
  return lines;
}

/** So many reasons fit in a message; the rest is in the history. */
const SAID = 3;
/** What to say after someone pressed the button: how many came in, and for what did not, how many and exactly why. */
export function scanSaid(r: { added: number; problems: Problem[] }, branch?: string): { type: 'success' | 'warning'; text: string } {
  const got = r.added ? `Nhận thêm ${r.added} ảnh mới.` : 'Không có ảnh mới.';
  const same = new Map<string, { p: Problem; n: number }>();
  for (const p of r.problems) {
    const key = `${p.branch} ${p.file === null} ${p.why}`;
    same.set(key, { p, n: (same.get(key)?.n ?? 0) + 1 });
  }
  const whys = [...same.values()].map(({ p, n }) => {
    const at = branch ? '' : `${p.branch}: `;
    // About the whole folder.
    if (p.file === null) return at + p.why;
    const why = p.why[0].toLowerCase() + p.why.slice(1);
    return why.startsWith('trùng') ? `${at}${n} ảnh bị ${why.replace(/\.$/, '')}, nên không nhận.` : `${at}${n} tệp không nhận: ${why}`;
  });
  // The folder could not be opened: "no new photos" would hide the real reason.
  const away = r.problems.some((p) => p.away !== undefined);
  const parts = [...(r.added || !away ? [got] : []), ...whys.slice(0, SAID), ...(whys.length > SAID ? [`Còn ${whys.length - SAID} lý do khác${branch ? '' : ', xem Lịch sử quét'}.`] : [])];
  return { type: whys.length ? 'warning' : 'success', text: (branch ? `${branch}: ` : '') + parts.join(' ') };
}

export const scanTime = (s: Scan) => `${dayjs(s.at).format('HH:mm DD/MM')}, ${s.auto ? 'tự động' : 'bấm tay'}`;
