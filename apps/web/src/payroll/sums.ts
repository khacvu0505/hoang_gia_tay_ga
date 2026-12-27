// What the pay of a group of people adds up to. Only who can be calculated is in the amounts, so that pay − advances − BHXH − transfers is always what is left to pay.
import type { Pay } from './calc';
import { type Line, overtimeOf, type PayRow } from './pay';

export type Sums = {
  /** With pay. */
  people: number;
  /** With pay, but nobody knows their days yet: in none of the numbers below. */
  unknown: number;
  /** People whose fine is not taken off yet. */
  noFine: number;
  /** A full month's pay. */
  total: number;
  /** By days, with the bonus, less the fine. */
  earned: number;
  bonus: number; advance: number; insurance: number; transfer: number;
  /** What is left to pay. */
  net: number;
  off: number; overtime: number; late: number;
};
type Known = PayRow & { line: Line; pay: Pay & { income: number; beforeFine: number } };
const known = (r: PayRow): r is Known => r.line !== null && r.pay !== null && r.pay.income !== null;

/** What one person gets, before the fine when there is none yet. null = nobody can say. */
export const netOf = (r: PayRow): number | null => (r.pay ? (r.pay.net ?? r.pay.beforeFine) : null);

export function sumOf(rows: PayRow[]): Sums {
  const all = rows.filter(known);
  const people = rows.filter((r) => r.pay).length;
  const sum = (of: (r: Known) => number) => all.reduce((a, r) => a + of(r), 0);
  const days = (of: (r: Known) => number) => Math.round(sum(of) * 100) / 100;
  return {
    people, unknown: people - all.length, noFine: all.filter((r) => r.pay.missing === 'fine').length,
    total: sum((r) => r.pay.total), earned: sum((r) => r.pay.income - (r.pay.fine ?? 0)),
    bonus: sum((r) => r.line.bonus), advance: sum((r) => r.line.advance), insurance: sum((r) => r.line.insurance), transfer: sum((r) => r.line.transfer),
    net: sum((r) => r.pay.beforeFine - (r.pay.fine ?? 0)),
    off: days((r) => r.pay.off ?? 0), overtime: days(overtimeOf), late: sum((r) => r.pay.late),
  };
}

export type BranchRows = { id: number; code: string; rows: PayRow[]; sums: Sums };
/** One entry for each branch, in the order of the rows. In a branch the people with pay come first: the others only wait for theirs. */
export function byBranch(rows: PayRow[]): BranchRows[] {
  const by = new Map<number, PayRow[]>();
  for (const r of rows) by.set(r.branchId, [...(by.get(r.branchId) ?? []), r]);
  return [...by].map(([id, list]) => ({ id, code: list[0].branch, rows: list.sort((a, b) => Number(!a.pay) - Number(!b.pay)), sums: sumOf(list) }));
}
