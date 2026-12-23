// Cần xử lý as questions: one answer settles every row behind it. Types, API calls and the sentences around them.
import { api } from '../api';
import { fmt, type CodeKind, type Retry } from '../catalog/catalog';

export type WaitingCode = { kind: CodeKind; code: string; rows: number; branchCodes: string[]; firstDay: string | null; lastDay: string | null };
export type WaitingWord = { word: string; rows: number };
export type KnownWord = { word: string; type: 'in' | 'out' };
export type Questions = { codes: WaitingCode[]; words: WaitingWord[]; known: KnownWord[] };

/** Answers a person has to give: one per word and per code; the rows with a problem of their own are one more together. The menu number (API) counts the same way. */
export const answerCount = (q: Pick<Questions, 'codes' | 'words'>, rows: number) => q.codes.length + q.words.length + (rows > 0 ? 1 : 0);

export const loadQuestions = (fileId?: number) => api<Questions>(`/errors/questions${fileId ? `?fileId=${fileId}` : ''}`);
/** Remembered: later files understand the word by themselves. */
export const answerWord = (word: string, type: 'in' | 'out') => api<{ retry: Retry }>('/errors/words', { method: 'POST', json: { word, type } });
export const forgetWord = (word: string) => api(`/errors/words/${encodeURIComponent(word)}`, { method: 'DELETE' });
export const ignoreRows = (what: { ids: number[] } | { kind: CodeKind | 'word'; value: string }) => api<{ ignored: number }>('/errors/ignore', { method: 'POST', json: what });

/** Where and when a code was used, to help remember whose it is: "3 lượt chấm ở CN05, từ 08/12/2026 đến 19/12/2026". */
export function aboutCode(c: WaitingCode): string {
  const at = c.kind === 'staff' && c.branchCodes.length > 0 ? ` ở ${c.branchCodes.join(', ')}` : '';
  const when = !c.firstDay || !c.lastDay ? '' : c.firstDay === c.lastDay ? `, ngày ${fmt(c.firstDay)}` : `, từ ${fmt(c.firstDay)} đến ${fmt(c.lastDay)}`;
  return `${c.rows} lượt chấm${at}${when}`;
}
