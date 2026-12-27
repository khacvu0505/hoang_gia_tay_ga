// How the days of a month are laid out, apart from the drawing so it can be tested.

const DAY = 26; // px a day needs for an amount of three digits ("264")
const DAY_WIDE = 36; // and from 1.000 tr on ("1.024")

/** One row where the amounts fit over the columns, else as many as they need. `per` = days in a full row. */
export function rowsFor(width: number, days: number, thousands: boolean): { rows: number; per: number } {
  if (width <= 0) return { rows: 1, per: days };
  const rows = Math.max(1, Math.ceil((days * (thousands ? DAY_WIDE : DAY)) / width));
  return { rows, per: Math.ceil(days / rows) };
}

/** Missing days that follow each other for the same reason, within the row from `a` up to `z` (not included). */
export function gapRuns(a: number, z: number, gone: (i: number) => boolean, why: (i: number) => string): { start: number; end: number; word: string }[] {
  const runs: { start: number; end: number; word: string }[] = [];
  for (let i = a; i < z; i++) {
    if (!gone(i)) continue;
    const [run, word] = [runs.at(-1), why(i)];
    if (run && run.end === i && run.word === word) run.end = i + 1;
    else runs.push({ start: i, end: i + 1, word });
  }
  return runs;
}

/** The amount over a column, in triệu: "264". When no day reaches 100 tr (one branch), with one decimal: "7,6". */
export const inMillions = (v: number, most: number) => (most < 99.95e6 ? (v / 1e6).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : Math.round(v / 1e6).toLocaleString('vi-VN'));
