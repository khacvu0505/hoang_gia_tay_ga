// "So với trước đây": which periods can be compared, and one sentence for those that cannot.
import { type CompareLine, compareLines, type Period, PERIOD_NAME } from './compare';

export type Past = {
  key: string;
  name: string;
  /** Beside the amount: "cùng kỳ tháng trước". */
  than: string;
  /** In the sentence of what cannot be compared: "tháng trước". */
  short: string;
  line: CompareLine | undefined;
};
export type ComparedPast = Past & { line: CompareLine & { now: number; before: number; change: number } };

const SAME = { days3: '', days7: '', month: 'cùng kỳ ', quarter: 'cùng kỳ ', year: 'cùng kỳ ' } as const;
/** The five periods up to a day, over the branches in `keep`. */
export const pastOf = (periods: Period[], keep: Set<string>): Past[] =>
  compareLines(periods, keep).map((line) => {
    const name = PERIOD_NAME[line.key];
    return { key: line.key, name: name.now, than: SAME[line.key] + name.before.toLowerCase(), short: name.before.toLowerCase(), line };
  });

export function splitPast(rows: Past[]): { shown: ComparedPast[]; not: string | null } {
  const can = (p: Past): p is ComparedPast => p.line != null && p.line.now !== null && p.line.before !== null && p.line.change !== null;
  const names = rows.filter((r) => !can(r)).map((r) => r.short);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} và ${names.at(-1)}` : names[0];
  return { shown: rows.filter(can), not: names.length ? `Chưa đủ sổ thu để so với ${list}.` : null };
}
