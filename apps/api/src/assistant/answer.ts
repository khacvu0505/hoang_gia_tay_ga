// One question, start to end: ask the AI, check its numbers, let it write once more, else say honestly that it did not work.
import { type Ai, Conversation, type Message, rules, type Used } from './ai.js';
import type { Chart } from './chart.js';
import { strangeNumbers } from './check.js';
import type { Facts } from './facts.js';
import { address } from './words.js';

/** Pages the numbers come from, by function. */
const PAGE: Record<string, string[]> = { sales: ['sales'], attendance: ['attendance'], often_late: ['attendance'], missing_data: ['sales', 'attendance'] };
export const NOT_SURE = 'Em chưa trả lời chắc chắn được câu này. Anh/chị xem số trên trang, hoặc hỏi lại ngắn hơn giúp em.';

export type Answer = { text: string; pages: string[]; chart?: Chart; sure: boolean; used: Used; called: string[]; strange: string[]; rejected: string[] };

/** `spend` is told what was used in any case, also when the AI fails half way: that part is paid for. */
export async function answer(ai: Ai, facts: Facts, messages: Message[], spend: (used: Used) => Promise<unknown>): Promise<Answer> {
  const [newest, all] = await Promise.all([facts.newest(), facts.branches()]);
  const branches = all.map(({ code, name }) => ({ code, name }));
  // "Nồi Tay Ga · 900 Tỉnh Lộ 10": people and the AI write only the address.
  const names = branches.flatMap((b) => [b.code, b.name, address(b.name)]);
  let chart: Chart | undefined; // the last one asked for
  const talk = new Conversation(ai, rules({ ...newest, branches }), messages, (name, args) => facts.get(name, args, (c) => (chart = c)));
  const days = [newest.today, newest.sales, newest.attendance].filter((d) => d !== null).map((d) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`);
  const check = (text: string | null) => (text ? strangeNumbers(text, [...talk.facts, ...messages.map((m) => m.content), ...days], names) : []);

  const rejected: string[] = [];
  let text: string | null;
  let strange: string[];
  try {
    text = await talk.write();
    strange = check(text);
    if (text && strange.length) {
      rejected.push(text);
      text = await talk.again(`These are not in the data: ${strange.join(', ')}. Write the answer again. Use only numbers from the function results, copied exactly.`);
      strange = check(text);
      if (text && strange.length) rejected.push(text);
    }
  } finally {
    if (talk.used.tokensIn > 0) await spend(talk.used);
  }
  const sure = text !== null && !strange.length;
  return { text: sure ? text! : NOT_SURE, pages: [...new Set(talk.called.flatMap((c) => PAGE[c] ?? []))], chart: sure ? chart : undefined, sure, used: talk.used, called: talk.called, strange, rejected };
}
