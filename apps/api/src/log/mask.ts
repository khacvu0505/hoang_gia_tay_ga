// What may be written in the log. Phones and plates of customers are cut, secrets never get in.
import { createHash } from 'node:crypto';

const RULES: [RegExp, string | ((...m: string[]) => string)][] = [
  [/\b([a-z]+:\/\/)[^\s/@]+@/gi, '$1***@'], // postgres://user:password@host
  [/\bBearer\s+\S+/gi, 'Bearer ***'],
  [/\b(sk|hg)[-_][\w-]{12,}/g, '$1-***'], // OpenAI keys, our own keys for machines
  [/\bbot\d+:[\w-]+/gi, 'bot***'],
  [/([?&](?:key|token|access_token|password|secret)=)[^&\s"]+/gi, '$1***'],
  [/(\/plate\/)\d+/g, '$1***'], // GET /customers/plate/10002
  // Database and JSON errors repeat the values they stumbled over.
  [/Key \(([^)]+)\)=\([^)]*\)/g, 'Key ($1)=(…)'],
  [/Failing row contains \(.*\)/gs, 'Failing row contains (…)'],
  [/(\.{3})?"[^\n]*"(\.{3})? is not valid JSON/g, '… is not valid JSON'],
  [/(?<![\d-])(?:\+?84|0)(?:[ .-]?\d){8,9}(?!\d)/g, (m) => { const d = m.replace(/\D/g, ''); return `${d.slice(0, 3)}****${d.slice(-3)}`; }],
  [/\b(\d{2}[- ]?[A-Z]{1,2}\d?)[- ]?(?:\d{3}\.?\d{2}|\d{4})\b/gi, '$1-***'],
];

export function mask(text: string, max = 500): string {
  let t = text;
  for (const [find, put] of RULES) t = typeof put === 'string' ? t.replace(find, put) : t.replace(find, put);
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** What an error says, short enough to read. Prisma puts the code around the call in its message; only the last line is the reason. */
export function reasonOf(e: unknown): string {
  if (!(e instanceof Error)) return mask(typeof e === 'string' ? e : 'Unknown error');
  const cause = e.cause instanceof Error ? e.cause.message : '';
  const lines = (e.message || cause || e.name).split('\n').map((l) => l.trim()).filter(Boolean);
  const call = /^Invalid `(.+?)` invocation/.exec(lines[0] ?? '')?.[1];
  return mask(call && lines.length > 1 ? `${call}: ${lines.at(-1)}` : lines.slice(0, 3).join(' '));
}

/** Only our own files, without the folders of this machine: that is where to look. */
export function stackOf(stack: unknown): string[] {
  const lines = (typeof stack === 'string' ? stack.slice(0, 20_000) : '').split('\n').map((l) => l.trim()).filter((l) => /^at |@/.test(l));
  const own = lines.filter((l) => !/node_modules|node:|<anonymous>\)?$/.test(l));
  return (own.length ? own : lines).slice(0, 12).map((l) => mask(l.replace(/(?:\w+:\/\/|\/)[^\s()]*?\/(?=apps\/|dist\/|src\/)/, ''), 200));
}

const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no 0/O or 1/I: people read it out over the phone
/** The same problem always gets the same code, also after a restart. Numbers do not count: "id 12" and "id 13" are one problem. */
export function codeOf(...parts: (string | undefined)[]): string {
  const h = createHash('sha256').update(parts.map((p) => (p ?? '').replace(/\d+/g, '#')).join('|')).digest();
  return `HG-${[0, 1, 2, 3].map((i) => LETTERS[h[i] & 31]).join('')}`;
}
