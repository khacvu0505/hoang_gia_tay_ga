// The pay table of one month: who is in it, what was typed, what the attendance says, and the result. No database here.
import type { MonthPerson } from '../dashboard/month.js';
import { type Attendance, type Pay, pay, PARTS, type Rule } from './calc.js';
import type { Line } from './input.js';

export type Person = { id: number; code: string; name: string; branchId: number; branch: string; startDate: string | null; endDate: string | null };
export type PayRow = {
  staffId: number;
  code: string;
  name: string;
  branchId: number;
  branch: string;
  /** null = nobody typed pay for this person yet. */
  line: Line | null;
  /** YYYY-MM this line was copied from; null = it was saved for this month. */
  copiedFrom: string | null;
  /** null = no sign of this person in the attendance of the month. */
  attendance: (Attendance & { /** Days nobody sent. They do not count as days off. */ noData: number }) | null;
  /** Began or left inside the month: never "the whole month" without somebody saying so. */
  partMonth: boolean;
  pay: Pay | null;
};

/** Until somebody saves others: what the client's payslips say. The fine is on none of them. */
export const DEFAULT_RULE: Rule = { stdDays: 30, freeOff: 3, factor: 1.5, lateFine: null };

export const lastDay = (month: string) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10);

/** What goes on to the next month: the pay itself. What belongs to one month only starts empty, "Miễn x1,5" too: the client decides it for each month. */
export function carryOver(l: Line): Line {
  const parts = Object.fromEntries(PARTS.map((p) => [p, l[p]])) as Record<(typeof PARTS)[number], number>;
  return { ...parts, title: l.title, stdDays: l.stdDays, noExtra: false, note: '', paidLeave: 0, overtime: 0, bonus: 0, insurance: 0, advance: 0, transfer: 0, off: null, late: null, work: null };
}

/** Someone who does not use the machine (a manager) is "vắng" every day. That is not 30 days off: nobody knows, a person has to say. */
export const seen = (m: MonthPerson | undefined): m is MonthPerson => m !== undefined && (m.work > 0 || m.off > 0);
const partOf = (p: Person, month: string) => (p.startDate !== null && p.startDate > `${month}-01`) || (p.endDate !== null && p.endDate < lastDay(month));

export function attendanceOf(p: Person, m: MonthPerson | undefined, month: string): PayRow['attendance'] {
  if (!seen(m)) return null;
  const partMonth = partOf(p, month);
  return { off: m.off + m.absent + m.half / 2, late: m.late, work: m.work, partMonth, noData: m.noData };
}

/** The newest line of an earlier month. `full`: paid for the whole month there, without any attendance (a manager); goes on in the next month. */
export type Before = { month: string; line: Line; full?: boolean };

export function buildRows(input: { month: string; people: Person[]; attendance: MonthPerson[]; saved: Map<number, Line>; before: Map<number, Before>; rule: Rule }): PayRow[] {
  const { month, rule } = input;
  const byId = new Map(input.attendance.map((m) => [m.staffId, m]));
  return input.people.map((p) => {
    const old = input.before.get(p.id);
    const own = input.saved.get(p.id);
    const attendance = attendanceOf(p, byId.get(p.id), month);
    const partMonth = partOf(p, month);
    const line = own ?? (old ? { ...carryOver(old.line), off: old.full && !attendance && !partMonth ? 0 : null } : null);
    return {
      staffId: p.id, code: p.code, name: p.name, branchId: p.branchId, branch: p.branch,
      line, copiedFrom: own || !old ? null : old.month, attendance, partMonth, pay: line && pay(line, attendance, rule),
    };
  });
}

/** Why the month cannot be closed yet, as a sentence. null = it can. */
export function whyNot(rows: PayRow[], over: boolean): string | null {
  if (!over) return 'Tháng này chưa hết nên chưa chốt được.';
  const paid = rows.filter((r) => r.pay);
  if (!paid.length) return 'Tháng này chưa có ai có lương.';
  const names = (l: PayRow[]) => `${l.slice(0, 3).map((r) => `${r.code} ${r.name}`).join(', ')}${l.length > 3 ? ` và ${l.length - 3} người khác` : ''}`;
  const unknown = paid.filter((r) => r.pay!.missing === 'attendance');
  if (unknown.length) return `Chưa có chấm công của ${names(unknown)}. Hãy gõ số ngày nghỉ hoặc số ngày đi làm của họ.`;
  const late = paid.filter((r) => r.pay!.missing === 'fine');
  if (late.length) return `Có ${late.length} người đi trễ mà chưa có mức phạt. Hãy đặt mức phạt ở "Cách tính lương".`;
  return null;
}
