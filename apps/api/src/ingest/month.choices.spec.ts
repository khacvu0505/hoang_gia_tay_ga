import { describe, expect, it } from 'vitest';
import { branchDayKey, type PunchDay } from './machine.diff.js';
import { agrees, type Choice, counted, type SavedDay, settle, typeDay, untypeDay } from './month.choices.js';
import type { DayFact } from './month.diff.js';

const D = '2026-11-09';
const K = `1|${D}`;
const m = (o: Partial<DayFact> = {}): DayFact => ({ staffId: 1, date: D, kind: 'full', branchId: 10, gridBranchId: 10, lateAt: null, ...o });
const s = (o: Partial<SavedDay> = {}): SavedDay => ({ ...m(), choice: null, fileKind: null, fileBranchId: null, fileLateAt: null, ...o });
const P: PunchDay = { staffId: 1, date: D, branchId: 10, in: '07:20', out: '17:40' };
const run = (old: SavedDay[], sheet: DayFact[], punches: PunchDay[] = [], choices: Record<string, Choice> = {}, sent: string[] = [branchDayKey(10, D)]) =>
  settle({ old, sheet, punches, sent: new Set(sent), today: '2026-11-20', inFile: new Set([1]), choices: new Map(Object.entries(choices)) });
/** Saves what was chosen, then sends the same sheet again: nothing may be asked or changed. */
const again = (r: { rows: SavedDay[] }, sheet: DayFact[], punches: PunchDay[] = []) => {
  const next = run(r.rows, sheet, punches);
  expect([next.ask, next.open, next.rows]).toEqual([[], false, r.rows]);
};

describe('sheet against the punches', () => {
  const OFF = [m({ kind: 'off' })];

  it('asks until there is an answer', () => {
    const r = run([], OFF, [P]);
    expect(r).toMatchObject({ open: true, ask: [{ staffId: 1, date: D, why: 'off', punches: P, old: null, sheet: OFF[0] }] });
  });

  it.each([
    ['sheet', { kind: 'off', choice: 'sheet', fileKind: null }],
    ['machine', { kind: 'off', choice: 'machine', fileKind: null }],
    [{ kind: 'half', branchId: 20 }, { kind: 'half', branchId: 20, choice: 'fixed', fileKind: 'off' }],
    [{ kind: 'off', branchId: 20 }, { kind: 'off', branchId: 10, choice: 'sheet', fileKind: null }], // typed the same as the sheet
  ] as [Choice, Partial<SavedDay>][])('%j is saved and remembered', (choice, want) => {
    const r = run([], OFF, [P], { [K]: choice });
    expect(r.open).toBe(false);
    expect(r.rows).toMatchObject([want]);
    again(r, OFF, [P]);
  });

  it('punches that came after a save without a question are asked when the same sheet comes again', () => {
    expect(run([s({ kind: 'off' })], OFF, [P])).toMatchObject({ open: true, ask: [{ why: 'off', old: null }] });
  });

  it('no difference: nothing asked, nothing chosen', () => {
    expect(run([], [m()], [P])).toMatchObject({ open: false, ask: [], rows: [{ choice: null }] });
  });
});

describe('sheet against the saved days', () => {
  it('a changed day follows the sheet without an answer, and leaves no choice behind', () => {
    const r = run([s()], [m({ kind: 'off' })]);
    expect(r).toMatchObject({ open: false, ask: [{ why: null, old: { kind: 'full' }, sheet: { kind: 'off' } }], rows: [{ kind: 'off', choice: null }] });
    expect(run([s()], [m({ kind: 'off' })], [], { [K]: 'sheet' }).rows).toEqual(r.rows);
  });

  it('the old day is kept, and only asked again when that cell changes again', () => {
    const r = run([s()], [m({ kind: 'off' })], [], { [K]: 'old' });
    expect(r.rows).toMatchObject([{ kind: 'full', choice: 'fixed', fileKind: 'off' }]);
    again(r, [m({ kind: 'off' })]);
    expect(run(r.rows, [m({ kind: 'half' })]).ask).toMatchObject([{ old: { kind: 'full', choice: 'fixed' }, sheet: { kind: 'half' } }]);
  });

  it('the old day is kept although the cell is empty now; without that answer it goes', () => {
    const r = run([s()], [], [], { [K]: 'old' });
    expect(r.rows).toMatchObject([{ kind: 'full', choice: 'fixed', fileKind: null }]);
    again(r, []);
    expect(run([s()], []).rows).toEqual([]);
  });

  it('the sheet was corrected to what was typed in the app: no question', () => {
    const typed = run([], [m({ kind: 'off' })], [P], { [K]: { kind: 'half', branchId: 10 } }).rows;
    const r = run(typed, [m({ kind: 'half' })], [P]);
    expect(r).toMatchObject({ ask: [], open: false, rows: [{ kind: 'half', choice: 'sheet', fileKind: null }] });
  });

  it('"Theo máy" was chosen, then the cell changed: asked again, and keeping the old one means the punches', () => {
    const old = [s({ kind: 'off', choice: 'machine' })];
    expect(run(old, [m({ kind: 'half' })], [P]).ask).toMatchObject([{ why: null, old: { choice: 'machine' } }]);
    expect(run(old, [m({ kind: 'half' })], [P], { [K]: 'old' }).rows).toMatchObject([{ kind: 'half', choice: 'machine' }]);
  });

  it('one day can differ from both; one answer settles it', () => {
    const r = run([s()], [m({ kind: 'off' })], [P]);
    expect(r).toMatchObject({ open: true, ask: [{ why: 'off', old: { kind: 'full' }, sheet: { kind: 'off' } }] });
    expect(r.ask).toHaveLength(1);
    expect(run([s()], [m({ kind: 'off' })], [P], { [K]: 'old' })).toMatchObject({ open: false, rows: [{ kind: 'full', choice: 'fixed' }] });
  });

  it('somebody who is not in the file loses all days, also typed ones, and is not asked day by day', () => {
    const gone = [s({ staffId: 2 }), s({ staffId: 2, date: '2026-11-10', choice: 'fixed' })];
    const r = run(gone, [m()], [P]);
    expect(r.ask).toEqual([]);
    expect(r.rows.map((x) => x.staffId)).toEqual([1]);
    expect(r.before).toHaveLength(2);
  });
});

it('an answer to a day that is no question any more is never dropped without a word', () => {
  expect(run([], [m()], [P], { [K]: 'machine' }).open).toBe(true);
  expect(run([], [m()], [P], { [K]: { kind: 'half', branchId: 10 } }).open).toBe(true);
  expect(run([], [m({ kind: 'off' })], [P], { [K]: 'old' }).open).toBe(true); // nothing saved to keep
  expect(run([s()], [m({ kind: 'off' })], [], { [K]: 'machine' }).open).toBe(true); // no difference with the punches
  expect(run([], [m()], [P], { [K]: 'sheet' })).toMatchObject({ open: false, rows: [{ choice: null }] });
});

it('agrees: with what is saved, or with what the sheet said then', () => {
  const o = s({ choice: 'fixed', fileKind: 'off', fileBranchId: 10 });
  expect([agrees(o, m()), agrees(o, m({ kind: 'off' })), agrees(o, m({ kind: 'half' }))]).toEqual([true, true, false]);
});

describe('typed on one day', () => {
  const who = { staffId: 1, date: D, home: 10 };
  const v = (o: object = {}) => ({ kind: 'full' as const, branchId: 10, at: null, ...o });

  it('no sheet: typed only, and taking it back leaves nothing', () => {
    const t = typeDay(who, null, v({ kind: 'half', branchId: 20 }))!;
    expect(t).toEqual(s({ kind: 'half', branchId: 20, choice: 'fixed' }));
    expect(untypeDay(t)).toBeNull();
  });

  it('over a sheet: what it said is kept, also after a second change, and comes back', () => {
    const sheet = s({ lateAt: '07:45' });
    const t = typeDay(who, sheet, v({ kind: 'off', branchId: 20 }))!;
    expect(t).toMatchObject({ kind: 'off', branchId: 10, choice: 'fixed', fileKind: 'full', fileBranchId: 10, fileLateAt: '07:45' });
    const again = typeDay(who, t, v({ at: '07:20' }))!;
    expect(again).toMatchObject({ kind: 'full', lateAt: '07:20', choice: 'fixed', fileLateAt: '07:45' });
    expect(untypeDay(again)).toEqual(sheet);
  });

  it('the same as the sheet is no change', () => {
    expect(typeDay(who, s({ kind: 'off' }), v({ kind: 'off', branchId: 20 }))).toEqual(s({ kind: 'off', choice: 'sheet' }));
  });

  it('absent: the sheet is set aside; without a sheet there is nothing to keep', () => {
    expect(typeDay(who, s(), v({ kind: 'absent' }))).toEqual(s({ choice: 'machine' }));
    expect(untypeDay(s({ choice: 'machine' }))).toEqual(s());
    expect(typeDay(who, s({ choice: 'fixed' }), v({ kind: 'absent' }))).toBeNull(); // was only typed
  });

  it('the same sheet sent again keeps the typed day; another cell asks', () => {
    const t = typeDay(who, s(), v({ kind: 'half' }))!;
    expect(run([t], [m()], [P])).toMatchObject({ ask: [], open: false, rows: [t] });
    expect(run([t], [m({ kind: 'off' })], [P]).ask).toHaveLength(1);
  });
});

it('counted: "Theo máy" counts the punches, and nothing without them', () => {
  expect(counted(s({ kind: 'off', choice: 'machine' }), { ...P, branchId: 20 })).toEqual({ kind: 'full', branchId: 20 });
  expect(counted(s({ choice: 'machine' }), undefined)).toBeNull();
  expect(counted(s({ kind: 'half' }), P)).toMatchObject({ kind: 'half' });
});
