// All amounts are made up.
import { type Attendance, pay, type Rule, type Typed } from './calc.js';

const RULE: Rule = { stdDays: 30, freeOff: 3, factor: 1.5, lateFine: 50_000 };
const typed = (o: Partial<Typed> = {}): Typed => ({
  base: 5_000_000, duty: 2_000_000, diligence: 1_000_000, allowance: 1_000_000, dinner: 400_000, lunch: 600_000, stay: 0, manager: 0,
  stdDays: null, noExtra: false, paidLeave: 0, overtime: 0, bonus: 0, insurance: 0, advance: 0, transfer: 0, off: null, late: null, work: null, ...o,
}); // 10.000.000
const at = (o: Partial<Attendance> = {}): Attendance => ({ off: 0, late: 0, work: 30, partMonth: false, ...o });

describe('pay of one month', () => {
  it('days off come off the 30 days, also in a month of 31', () => {
    expect(pay(typed(), at({ off: 1, work: 30 }), RULE)).toMatchObject({ total: 10_000_000, days: 29, extra: 0, income: 9_667_000, net: 9_667_000, missing: null });
    expect(pay(typed(), at({ work: 31 }), RULE)).toMatchObject({ days: 30, net: 10_000_000 });
  });

  it('3 days off is still normal, more counts x1,5 for every day', () => {
    expect(pay(typed(), at({ off: 3 }), RULE)).toMatchObject({ days: 27, extra: 0 });
    expect(pay(typed(), at({ off: 3.5 }), RULE)).toMatchObject({ days: 24.75, extra: 1.75, income: 8_250_000 });
    expect(pay(typed(), at({ off: 6 }), RULE)).toMatchObject({ days: 21, extra: 3, income: 7_000_000 });
    expect(pay(typed({ noExtra: true }), at({ off: 6 }), RULE)).toMatchObject({ days: 24, extra: 0, income: 8_000_000 });
    expect(pay(typed(), at({ off: 25 }), RULE)).toMatchObject({ days: 0, income: 0 }); // never below 0
  });

  it('paid leave: the day is an off day in the attendance, and it is paid', () => {
    expect(pay(typed({ paidLeave: 1 }), at({ off: 1 }), RULE)).toMatchObject({ off: 0, days: 29, income: 10_000_000 });
    expect(pay(typed({ paidLeave: 2 }), at({ off: 5 }), RULE)).toMatchObject({ off: 3, extra: 0, days: 25, income: 9_000_000 });
    expect(pay(typed({ paidLeave: 1, off: 1 }), at({ off: 9 }), RULE)).toMatchObject({ off: 1, days: 28, income: 9_667_000 }); // typed as in the client's table
  });

  it('began or left during the month: the days worked count', () => {
    expect(pay(typed(), at({ off: 1, work: 15, partMonth: true }), RULE)).toMatchObject({ days: 15, extra: 0, income: 5_000_000 });
    expect(pay(typed({ overtime: 1 }), at({ work: 14, partMonth: true }), RULE)).toMatchObject({ days: 15 });
    expect(pay(typed({ work: 6 }), at({ off: 24 }), RULE)).toMatchObject({ days: 6, extra: 0, income: 2_000_000 });
    expect(pay(typed({ off: 2 }), at({ work: 15, partMonth: true }), RULE)).toMatchObject({ days: 28 }); // typed wins
  });

  it('own công chuẩn, overtime, bonus and what is taken off', () => {
    expect(pay(typed({ stdDays: 26, off: 0, overtime: 1 }), null, RULE)).toMatchObject({ std: 26, days: 27, income: 10_385_000 });
    expect(pay(typed({ bonus: 500_000, insurance: 300_000, advance: 2_000_000, transfer: 4_000_000 }), at({ late: 2 }), RULE)).toMatchObject({ income: 10_500_000, beforeFine: 4_200_000, fine: 100_000, net: 4_100_000 });
    expect(pay(typed({ advance: 12_000_000 }), at(), RULE).net).toBe(-2_000_000);
  });

  it('rounds half a thousand up, exactly', () => {
    expect(pay(typed({ base: 5_015_000 }), at({ off: 1 }), RULE).income).toBe(9_681_000); // 9.681.166
    expect(pay(typed({ base: 5_045_000, stdDays: 30 }), at({ off: 3 }), RULE).income).toBe(9_041_000); // 9.040.500
  });

  it('what is not known is not 0', () => {
    expect(pay(typed(), null, RULE)).toMatchObject({ off: null, days: null, net: null, missing: 'attendance' });
    expect(pay(typed(), at({ late: 1 }), { ...RULE, lateFine: null })).toMatchObject({ beforeFine: 10_000_000, fine: null, net: null, missing: 'fine' });
    expect(pay(typed(), at(), { ...RULE, lateFine: null })).toMatchObject({ net: 10_000_000, missing: null }); // nobody late: no fine needed
    expect(pay(typed({ late: 0 }), at({ late: 3 }), { ...RULE, lateFine: null })).toMatchObject({ net: 10_000_000 });
  });
});
