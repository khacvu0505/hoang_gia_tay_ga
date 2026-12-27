import { describe, expect, it } from 'vitest';
import type { BranchDay } from './attendanceDay';
import { dayInRange, dayOf, filterPeople, filtersFor, problemsFirst, readAttendanceLink, troubleFirst, type Person } from './dayLists';

const person = (code: string, p: Partial<Person>): Person => ({
  staffId: 1, code, name: code, branchCode: 'CN01', status: 'on_time', firstIn: '07:00', lastOut: '17:40', lateMin: 0, earlyMin: 0, missingOut: false, ...p,
});
const branch = (code: string, b: Partial<BranchDay>): BranchDay => ({
  branchId: 1, code, name: code, staffTotal: 5, present: 5, late: 0, absent: 0, early: 0, missingOut: 0,
  sourceStatus: 'received', closedReason: null, closedPunchStaff: 0, off: 0, offPunched: 0, ...b,
});

describe('people lists', () => {
  const people = [
    person('ok', {}),
    person('late', { status: 'late', lateMin: 5 }),
    person('lateEarly', { status: 'late', lateMin: 5, earlyMin: 9 }),
    person('noOut', { lastOut: null, missingOut: true }),
    person('gone', { status: 'absent', firstIn: null, lastOut: null }),
    person('free', { status: 'off', firstIn: null, lastOut: null }),
  ];
  it.each([
    ['all', ['ok', 'late', 'lateEarly', 'noOut', 'gone', 'free']],
    ['present', ['ok', 'late', 'lateEarly', 'noOut']],
    ['on_time', ['ok', 'noOut']],
    ['late', ['late', 'lateEarly']],
    ['absent', ['gone']],
    ['off', ['free']],
    ['early', ['lateEarly']],
    ['missingOut', ['noOut']],
  ] as const)('%s', (key, codes) => expect(filterPeople(people, key).map((p) => p.code)).toEqual(codes));
  it('buttons only for groups with somebody, and the one a link asked for', () => {
    expect(filtersFor(people, 'all').map((f) => `${f.label} ${f.count}`)).toEqual(['Tất cả 6', 'Vắng 1', 'Trễ 2', 'Về sớm 1', 'Không chấm ra 1', 'Đúng giờ 2', 'Nghỉ 1']);
    expect(filtersFor([person('ok', {})], 'all')).toEqual([]);
    expect(filtersFor([person('ok', {})], 'late').map((f) => f.key)).toEqual(['all', 'late', 'on_time']);
  });
  it('trouble first, days off last, the given list stays', () => {
    expect(troubleFirst([...people, person('later', { status: 'late', lateMin: 30 }), person('early', { earlyMin: 3 })]).map((p) => p.code)).toEqual(['gone', 'later', 'lateEarly', 'late', 'early', 'noOut', 'ok', 'free']);
    expect(people[0].code).toBe('ok');
  });
  it('says the day of a person', () => {
    const said = (p: Partial<Person>) => { const d = dayOf(person('x', p)); return `${d.times}: ${d.what.join(', ')}`; };
    expect(said({})).toBe('vào 07:00, ra 17:40: Đúng giờ');
    expect(said({ status: 'late', lateMin: 5, earlyMin: 9 })).toBe('vào 07:00, ra 17:40: Trễ 5 phút, Về sớm 9 phút');
    expect(said({ lastOut: null, missingOut: true })).toBe('vào 07:00, không chấm ra: Đúng giờ');
    expect(said({ status: 'absent', firstIn: null, lastOut: null })).toBe('không chấm công: Vắng');
    expect(said({ firstIn: null, lastOut: null })).toBe('không có giờ chấm: Có đi làm');
    expect(said({ firstIn: null })).toBe('không chấm vào, ra 17:40: Đúng giờ');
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
