// The pay of one person for one month: only the calculation, as in the client's Excel. See plans/2026-12-26-payroll.md
// The same file is in apps/api/src/payroll and apps/web/src/payroll (the page shows the result while somebody types). A test keeps them equal.

/** The parts of a full month's pay, in the order of the client's table. */
export const PARTS = ['base', 'duty', 'diligence', 'allowance', 'dinner', 'lunch', 'stay', 'manager'] as const;
export type Part = (typeof PARTS)[number];

export type Rule = {
  stdDays: number;
  /** More unpaid days off than this: each of them counts `factor` times. */
  freeOff: number;
  factor: number;
  /** For one time late. null = nobody said it yet. */
  lateFine: number | null;
};

/** What a person types or the client's file says. Amounts in đồng. */
export type Typed = Record<Part, number> & {
  /** Another công chuẩn than the rule. */
  stdDays: number | null;
  /** "Miễn x1,5". */
  noExtra: boolean;
  paidLeave: number;
  overtime: number;
  bonus: number;
  insurance: number;
  advance: number;
  transfer: number;
  /** These three replace what the attendance says. null = use the attendance. */
  off: number | null;
  late: number | null;
  work: number | null;
};

/** What the attendance says. */
export type Attendance = {
  /** Days off, absent, and half days as 0,5. Paid leave is in it: the attendance does not know who pays. */
  off: number;
  late: number;
  work: number;
  /** Began or left during the month: the days worked count, not the days off. */
  partMonth: boolean;
};

export type Pay = {
  total: number;
  std: number;
  /** Unpaid days off. */
  off: number | null;
  /** Days taken off on top, for too many days off. */
  extra: number;
  /** Days that are paid, without paid leave. */
  days: number | null;
  late: number;
  /** By days, with the bonus. */
  income: number | null;
  /** Before the fine; the same as `net` when there is none. */
  beforeFine: number | null;
  fine: number | null;
  net: number | null;
  /** Why there is no `net`. */
  missing: 'attendance' | 'fine' | null;
};

const tidy = (days: number) => Math.round(days * 10_000) / 10_000;
/** total ÷ std × days, to 1.000 đ, half up. In whole numbers: 0,5 must not get lost in the decimals. */
function byDays(total: number, std: number, days: number): number {
  const above = total * Math.round(days * 10_000);
  const below = std * 10_000 * 1000;
  return Math.floor((2 * above + below) / (2 * below)) * 1000;
}

export function pay(t: Typed, a: Attendance | null, rule: Rule): Pay {
  const total = PARTS.reduce((sum, p) => sum + t[p], 0);
  const std = t.stdDays ?? rule.stdDays;
  const late = t.late ?? a?.late ?? 0;
  const off = t.off ?? (a ? Math.max(0, tidy(a.off - t.paidLeave)) : null);
  const direct = t.work ?? (a?.partMonth && t.off === null ? tidy(a.work + t.overtime) : null);
  const extra = direct === null && off !== null && off > rule.freeOff && !t.noExtra ? tidy(off * (rule.factor - 1)) : 0;
  const days = direct ?? (off === null ? null : Math.max(0, tidy(std - t.paidLeave - off - extra + t.overtime)));
  const base = { total, std, off, extra, days, late };
  if (days === null) return { ...base, income: null, beforeFine: null, fine: null, net: null, missing: 'attendance' };
  const income = byDays(total, std, days + t.paidLeave) + t.bonus;
  const beforeFine = income - t.insurance - t.advance - t.transfer;
  const fine = late === 0 ? 0 : rule.lateFine === null ? null : late * rule.lateFine;
  return { ...base, income, beforeFine, fine, net: fine === null ? null : beforeFine - fine, missing: fine === null ? 'fine' : null };
}
