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

export const scanTime = (s: Scan) => `${dayjs(s.at).format('HH:mm DD/MM')}, ${s.auto ? 'tự động' : 'bấm tay'}`;
