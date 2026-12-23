// The guard against made-up numbers: every number of an answer must be in the facts it was written from (or in the question).
// It does not see a right number put with the wrong branch; the trial questions look for that.

/** A day ("22/12", "22/12/2026") or a part of a whole ("146/152"); both are known only as they stand in the facts. */
const PAIR = /(?<!\d)\d+\/\d+(?:\/\d{4})?(?!\d)/g;
/** A member of staff, marked in the facts: #NV019. */
export const STAFF = /#[\p{L}\d]+(?:[._-][\p{L}\d]+)*/gu;
const NUMBER = /(\d[\d.,]*\d|\d)(?:\s*(tỷ|tỉ|triệu|tr|%|đồng|đ)(?!\p{L}))?/giu;
const UNIT: Record<string, string> = { tỷ: 'tỷ', tỉ: 'tỷ', triệu: 'tr', tr: 'tr', '%': '%', đồng: 'đ', đ: 'đ' };

/** "1.234,50" → "1234.5". A dot not followed by three digits is a decimal point. */
function plain(text: string): string {
  const n = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text.replace(/\.(?=\d{3}(\D|$))/g, '');
  return String(Number(n));
}

function numbersIn(text: string, names: string[]): Set<string> {
  let rest = text;
  // Addresses hold numbers ("900 Tỉnh Lộ 10"); they are names, not amounts. Longest first, so no name cuts another one.
  for (const n of [...names].sort((a, b) => b.length - a.length)) rest = rest.replaceAll(n, ' ');
  const out = new Set<string>();
  rest = rest.replace(STAFF, (c) => (out.add(c), ' '));
  rest = rest.replace(PAIR, (d) => {
    const [a, b] = d.split('/').map(Number);
    out.add(`${a}/${b}`);
    return ' ';
  });
  for (const [, n, unit] of rest.matchAll(NUMBER)) out.add(plain(n) + (unit ? ` ${UNIT[unit.toLowerCase()]}` : ''));
  return out;
}

/** The numbers, dates and codes of `answer` that are in none of `sources`. Empty = fine. `names`: codes, names and addresses of the branches. */
export function strangeNumbers(answer: string, sources: string[], names: string[]): string[] {
  const known = numbersIn(sources.join('\n'), names);
  // "16–22/12" is written for "16/12–22/12": the day alone is known too, and so are the month and the year.
  for (const s of sources) for (const d of s.match(PAIR) ?? []) for (const part of d.split('/')) known.add(String(Number(part)));
  return [...numbersIn(answer, names)].filter((n) => !known.has(n));
}
