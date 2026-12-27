import { describe, expect, it } from 'vitest';
import type { DayRow } from './attendanceDay';
import { besideUsual, usualDay } from './usual';

const row = (day: number, o: Partial<DayRow> = {}): DayRow => ({ date: `2026-12-${String(day).padStart(2, '0')}`, staffTotal: 152, present: 148, late: 10, absent: 4, early: 5, missingOut: 0, off: 0, branchesMissing: 0, branchesClosed: 0, avgLateMin: null, ...o });

describe('a usual day', () => {
  it('is the average of the days before, not of the day itself', () => {
    expect(usualDay([row(17), row(18, { late: 13 }), row(19), row(20, { late: 90, absent: 60 })], '2026-12-20')).toEqual({ absent: 4, late: 11, early: 5, missingOut: 0 });
  });
  it('leaves out days when a branch sent nothing or nobody worked', () => {
    const days = [row(15), row(16), row(17), row(18, { absent: 0, branchesMissing: 3 }), row(19, { staffTotal: 0, absent: 0 }), row(20)];
    expect(usualDay(days, '2026-12-20')?.absent).toBe(4);
  });
  it('says nothing with fewer than three days', () => {
    expect(usualDay([row(18), row(19), row(20)], '2026-12-20')).toBeNull();
    expect(usualDay([], '2026-12-20')).toBeNull();
  });
  it('words: never two equal numbers beside each other', () => {
    expect([besideUsual(6, 4.2), besideUsual(4, 4.4), besideUsual(2, 0.3), besideUsual(0, 0.3), besideUsual(0, 4)]).toEqual(['mọi ngày khoảng 4', 'như mọi ngày', 'mọi ngày không ai', 'như mọi ngày', 'mọi ngày khoảng 4']);
  });
});
