import { describe, expect, it } from 'vitest';
import { branchDayKey, machineDiffs, type PunchDay } from './machine.diff.js';
import type { DayFact } from './month.diff.js';

const D = '2026-11-09';
const TODAY = '2026-11-20';
const mark = (o: Partial<DayFact> = {}): DayFact => ({ staffId: 1, date: D, kind: 'full', branchId: 10, gridBranchId: 10, lateAt: null, ...o });
const punch = (o: Partial<PunchDay> = {}): PunchDay => ({ staffId: 1, date: D, branchId: 10, in: '07:20', out: '17:40', ...o });
const why = (m: DayFact, p: PunchDay[], sent: string[] = [branchDayKey(10, D)]) => machineDiffs([m], p, new Set(sent), TODAY).map((x) => x.why);

describe('sheet against punches', () => {
  it.each([
    ['day off, yet punches', mark({ kind: 'off' }), [punch()], ['off']],
    ['day off with punches at another branch is asked once, as a day off', mark({ kind: 'off' }), [punch({ branchId: 20 })], ['off']],
    ['full day, no punch', mark(), [], ['no_punch']],
    ['half day, no punch', mark({ kind: 'half' }), [], ['no_punch']],
    ['another branch than the first punch', mark({ branchId: 20 }), [punch()], ['branch']],
    ['half day at another branch', mark({ kind: 'half', branchId: 20 }), [punch()], ['branch']],
    ['day off, no punch: the same', mark({ kind: 'off' }), [], []],
    ['full day with punches: the same', mark(), [punch()], []],
    ['half day with punches: the sheet knows', mark({ kind: 'half' }), [punch()], []],
    ['another hour is not asked', mark({ lateAt: '07:45' }), [punch()], []],
    ['only an "out" is a punch too', mark({ kind: 'off' }), [punch({ in: null })], ['off']],
  ])('%s', (_name, m, p, want) => {
    expect(why(m, p)).toEqual(want);
  });

  it('no punch is only a difference when the machine of the branch worked at sent that day', () => {
    expect(why(mark(), [], [])).toEqual([]);
    expect(why(mark({ branchId: 20 }), [])).toEqual([]); // own branch 10 sent, branch 20 did not
    expect(why(mark({ branchId: 20 }), [], [branchDayKey(20, D)])).toEqual(['no_punch']);
    expect(why(mark(), [], [branchDayKey(10, '2026-11-08')])).toEqual([]); // another day
  });

  it('today and later are not compared', () => {
    expect(machineDiffs([mark({ kind: 'off' })], [punch()], new Set(), D)).toEqual([]);
    expect(machineDiffs([mark({ kind: 'off' })], [punch()], new Set(), '2026-11-10')).toHaveLength(1);
  });

  it('punches of somebody else or without a mark do nothing; the list is by person, then day', () => {
    const marks = [mark({ staffId: 2, kind: 'off' }), mark({ kind: 'off', date: '2026-11-10' }), mark({ kind: 'off' })];
    const punches = [punch({ staffId: 2 }), punch({ date: '2026-11-10' }), punch(), punch({ staffId: 3 })];
    expect(machineDiffs(marks, punches, new Set(), TODAY).map((x) => [x.staffId, x.date, x.punches?.in])).toEqual([[1, D, '07:20'], [1, '2026-11-10', '07:20'], [2, D, '07:20']]);
  });
});
