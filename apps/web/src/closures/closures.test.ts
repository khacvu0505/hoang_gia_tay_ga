import { describe, expect, it } from 'vitest';
import { companyClosedReason, dayCount, isPast, type Closure } from './closures';

const c = (branchId: number | null, dateFrom: string, dateTo: string, reason: string): Closure => ({
  id: 1, branchId, branch: null, dateFrom, dateTo, reason,
});

describe('companyClosedReason', () => {
  const list = [c(null, '2027-02-05', '2027-02-12', 'Tết'), c(3, '2026-12-25', '2026-12-25', 'Đi du lịch')];
  it('only closures for every branch count', () => {
    expect(companyClosedReason(list, '2027-02-05')).toBe('Tết');
    expect(companyClosedReason(list, '2027-02-12')).toBe('Tết');
    expect(companyClosedReason(list, '2027-02-13')).toBeNull();
    expect(companyClosedReason(list, '2026-12-25')).toBeNull(); // one branch only
  });
});

describe('dayCount / isPast', () => {
  it('counts both ends', () => {
    expect(dayCount('2026-12-25', '2026-12-25')).toBe(1);
    expect(dayCount('2027-02-05', '2027-02-12')).toBe(8);
  });
  it('a closure ending today is not past yet', () => {
    expect(isPast(c(1, '2026-12-20', '2026-12-21', 'x'), '2026-12-21')).toBe(false);
    expect(isPast(c(1, '2026-12-20', '2026-12-20', 'x'), '2026-12-21')).toBe(true);
  });
});
