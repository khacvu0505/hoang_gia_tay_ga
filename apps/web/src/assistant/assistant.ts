// Trợ lý AI: questions about the numbers (GET /assistant, POST /assistant/ask). It only reads.
import { useEffect, useState } from 'react';
import type { PageKey } from '../App';
import { api } from '../api';
import type { FilledBar } from '../sales/barText';
import type { PeriodKey } from '../sales/compare';

export type People = Record<string, { id: number; name: string }>;
/** Drawn by ChatChart; the same shape as apps/api/src/assistant/chart.ts. */
export type Chart =
  | { kind: 'list'; of: 'branch' | 'staff'; tone: 'up' | 'down' | 'plain'; title: string; about: string; rows: { code: string; label: string; value: number; text: string }[] }
  | { kind: 'periods'; period: PeriodKey; title: string; about: string; to: string; bars: FilledBar[] }
  | { kind: 'days'; title: string; about: string; days: { date: string; late: number; absent: number }[] };
export type Reply = { text: string; pages: string[]; people: People; chart?: Chart };
/** `failed`: could not be answered (no connection, limit reached); never sent along with the next question. */
export type Said = { role: 'user'; text: string } | ({ role: 'assistant'; failed?: boolean } & Reply);

/** All four can be answered with what is in the app today. */
export const QUESTIONS = [
  { icon: 'day', ask: 'Tóm tắt tình hình hôm nay', short: 'Tóm tắt', about: 'Doanh thu, chấm công và phần còn thiếu' },
  { icon: 'people', ask: 'Ai đi trễ, ai vắng?', short: 'Trễ, vắng', about: 'Theo ngày chấm công mới nhất' },
  { icon: 'drop', ask: 'Chi nhánh nào giảm nhiều nhất?', short: 'Giảm nhiều', about: 'Doanh thu so với trước đó' },
  { icon: 'book', ask: 'Chi nhánh nào chưa có sổ thu?', short: 'Thiếu sổ thu', about: 'Để nhắc chi nhánh gửi ảnh' },
] as const;
/** Small buttons once the chat has started: all but the one just asked. */
export const nextQuestions = (said: Said[]) => {
  const last = said.findLast((s) => s.role === 'user')?.text;
  return last === undefined ? [] : QUESTIONS.filter((q) => q.ask !== last);
};
export const PAGE_LINK: Partial<Record<string, { page: PageKey; label: string }>> = {
  sales: { page: 'sales', label: 'Xem Kinh doanh' },
  attendance: { page: 'attendance', label: 'Xem Chấm công' },
};

/** The longest question, the same as on the server. */
export const MAX_QUESTION = 500;
const BEFORE = 6;
/** What was said so far, for "còn CN10 thì sao?". A question without an answer is left out with its failure. */
export function before(said: Said[]): { role: 'user' | 'assistant'; content: string }[] {
  return said
    .filter((s, i) => (s.role === 'assistant' ? !s.failed : !(said[i + 1] as { failed?: boolean } | undefined)?.failed))
    .slice(-BEFORE)
    .map((s) => ({ role: s.role, content: s.text }));
}

export const ask = (question: string, said: Said[]) => api<Reply>('/assistant/ask', { method: 'POST', json: { question, before: before(said) } });

export type Part = string | { id: number; name: string };
/** The answer in lines, with names in the place of "#NV019". A code nobody has stays as a code. */
export function linesOf(text: string, people: People): { item: boolean; parts: Part[] }[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const item = /^[-•] /.test(l);
      const parts = (item ? l.slice(2) : l).split(/(#[\p{L}\d]+(?:[._-][\p{L}\d]+)*)/u).filter(Boolean);
      return { item, parts: parts.map((p) => (p.startsWith('#') ? (people[p.slice(1)] ?? p.slice(1)) : p)) };
    });
}

const COUNT = /((?<![\p{L}\d/.,-])\d+(?:[.,]\d+)*(?:\/\d+)?(?:%|\s?(?:tỷ|triệu|tr|đ|lượt|lần|phút|giờ|nhân viên|người|chi nhánh|câu hỏi|đi trễ|trễ|vắng)(?!\p{L})))/u;
/** Cuts a text so that amounts and counts can be shown bold: odd places are the numbers. Dates and branch codes stay plain. */
export const cutNumbers = (text: string) => text.split(COUNT);

/** Whether to show the button: only for the owner, and only when it is set up on the server. */
const WAS_ON = 'hg.ask'; // the last answer: the menu starts with it, so its lines do not move down when the answer comes
export function useAssistantOn(owner: boolean): boolean {
  const [on, setOn] = useState(() => owner && localStorage.getItem(WAS_ON) === '1');
  useEffect(() => {
    if (!owner) return setOn(false);
    api<{ on?: boolean }>('/assistant')
      .then((s) => {
        setOn(s.on === true);
        localStorage.setItem(WAS_ON, s.on === true ? '1' : '0');
      })
      .catch(() => setOn(false));
  }, [owner]);
  return on;
}
