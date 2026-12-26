import { type DayFact, monthChanges } from './month.diff.js';

const f = (staffId: number, day: number, x: Partial<DayFact> = {}): DayFact => ({ staffId, date: `2026-10-0${day}`, kind: 'full', branchId: 1, gridBranchId: 1, lateAt: null, ...x });
const run = (before: DayFact[], after: DayFact[]) => monthChanges(before, after, (id) => `N${id}`, (id) => `CN0${id}`);

describe('monthChanges', () => {
  it('nothing changed: nothing to look at', () => {
    expect(run([f(1, 1), f(1, 2, { kind: 'off' })], [f(1, 1), f(1, 2, { kind: 'off' })])).toEqual([]);
  });

  it('every kind of change of a day, in the words of the grid', () => {
    const before = [f(1, 1), f(1, 2), f(1, 3), f(1, 4), f(1, 5, { branchId: 5 })];
    const after = [f(1, 1, { kind: 'off' }), f(1, 2, { branchId: 5 }), f(1, 3, { lateAt: '07:35' }), f(1, 5), f(1, 6, { kind: 'half' })];
    expect(run(before, after)).toEqual([{ staffId: 1, name: 'N1', kind: 'changed', days: [
      { date: '2026-10-01', from: '1', to: 'OFF' }, { date: '2026-10-02', from: '1', to: 'CN05' }, { date: '2026-10-03', from: '1', to: '07:35' },
      { date: '2026-10-04', from: '1', to: null }, { date: '2026-10-05', from: 'CN05', to: '1' }, { date: '2026-10-06', from: null, to: '0,5' },
    ] }]);
  });

  it('a new person and one who is not in the file any more', () => {
    expect(run([f(2, 1)], [f(-8, 1)]).map((c) => [c.staffId, c.kind])).toEqual([[2, 'removed'], [-8, 'added']]);
  });

  it('another branch wrote the day: said from the branch of the new file; off is off in both', () => {
    const [c] = run([f(3, 1), f(3, 2, { kind: 'off' })], [f(3, 1, { branchId: 9, gridBranchId: 9 }), f(3, 2, { kind: 'off', branchId: 9, gridBranchId: 9 })]);
    expect(c.days).toEqual([{ date: '2026-10-01', from: 'CN01', to: '1' }]);
  });
});
