import { describe, expect, it } from 'vitest';
import type { BranchDay } from './attendanceDay';
import { CARD_LIST, dayInRange, filterPeople, hasProblem, PEOPLE_FILTERS, problemsFirst, readAttendanceLink, type Person } from './dayLists';
import { KPIS } from './kpis';

const person = (code: string, p: Partial<Person>): Person => ({
  staffId: 1, code, name: code, branchCode: 'CN01', status: 'on_time', firstIn: '07:00', lastOut: '17:40', lateMin: 0, earlyMin: 0, missingOut: false, ...p,
});
const branch = (code: string, b: Partial<BranchDay>): BranchDay => ({
  branchId: 1, code, name: code, staffTotal: 5, present: 5, late: 0, absent: 0, early: 0, missingOut: 0,
  sourceStatus: 'received', closedReason: null, closedPunchStaff: 0, ...b,
});

describe('people lists', () => {
  const people = [
    person('ok', {}),
    person('late', { status: 'late', lateMin: 5 }),
    person('lateEarly', { status: 'late', lateMin: 5, earlyMin: 9 }),
    person('noOut', { lastOut: null, missingOut: true }),
    person('gone', { status: 'absent', firstIn: null, lastOut: null }),
  ];
  it.each([
    ['all', ['ok', 'late', 'lateEarly', 'noOut', 'gone']],
    ['present', ['ok', 'late', 'lateEarly', 'noOut']],
    ['on_time', ['ok', 'noOut']],
    ['late', ['late', 'lateEarly']],
    ['absent', ['gone']],
    ['early', ['lateEarly']],
    ['missingOut', ['noOut']],
  ] as const)('%s', (key, codes) => expect(filterPeople(people, key).map((p) => p.code)).toEqual(codes));

  it('every card is either a people list or one of the two that go elsewhere', () => {
    expect(KPIS.map((k) => k.key).filter((k) => !CARD_LIST[k])).toEqual(['branchesMissing', 'openErrors']);
    expect(Object.values(CARD_LIST).every((f) => PEOPLE_FILTERS.some((x) => x.key === f))).toBe(true);
  });
});

describe('branches', () => {
  it('no data first, then most late + absent, then small problems, then code; closed last; input untouched', () => {
    const list = [
      branch('CN01', {}),
      branch('CN02', { sourceStatus: 'closed', staffTotal: 0, present: 0 }),
      branch('CN03', { early: 3 }),
      branch('CN04', { late: 1 }),
      branch('CN05', { late: 1, absent: 1 }),
      branch('CN06', { sourceStatus: 'missing', present: 0, absent: 1 }),
      branch('CN07', { late: 2 }),
    ];
    expect(problemsFirst(list).map((b) => b.code)).toEqual(['CN06', 'CN05', 'CN07', 'CN04', 'CN03', 'CN01', 'CN02']);
    expect(list[0].code).toBe('CN01');
  });
  it('hasProblem', () => {
    expect(hasProblem(branch('a', {}))).toBe(false);
    expect(hasProblem(branch('a', { missingOut: 1 }))).toBe(true);
    expect(hasProblem(branch('a', { sourceStatus: 'missing' }))).toBe(true);
    expect(hasProblem(branch('a', { sourceStatus: 'closed', staffTotal: 0 }))).toBe(false);
    expect(hasProblem(branch('a', { sourceStatus: 'closed', staffTotal: 0, closedPunchStaff: 2 }))).toBe(true);
  });
});

describe('links into the page', () => {
  it('reads what it knows and drops the rest', () => {
    expect(readAttendanceLink('#/attendance')).toEqual({});
    expect(readAttendanceLink('#/attendance?date=2026-12-21&list=absent')).toEqual({ date: '2026-12-21', list: 'absent' });
    expect(readAttendanceLink('#/dashboard?branch=3')).toEqual({ branchId: 3 });
    expect(readAttendanceLink('#/attendance?date=21/12&list=x&branch=-1')).toEqual({});
  });
  it('a day outside the data falls back to the newest day', () => {
    const meta = { firstDate: '2026-12-07', lastDate: '2026-12-20' };
    expect(dayInRange('2026-12-10', meta)).toBe('2026-12-10');
    expect(dayInRange('2026-12-21', meta)).toBe('2026-12-20');
    expect(dayInRange(undefined, meta)).toBe('2026-12-20');
  });
});
