// A sheet, the days saved before and the punches: which days somebody has to choose, and what is saved after the choice.
// The answer is remembered on the day (core.day_mark.choice), so the same sheet sent again asks nothing. No database here.
import { dayKey, machineDiffs, type MachineWhy, type PunchDay } from './machine.diff.js';
import { type DayFact, type Fact, sameFact } from './month.diff.js';

/** old: keep what is saved. An object: typed in the app, because neither is right. */
export type Choice = 'sheet' | 'machine' | 'old' | { kind: 'full' | 'half' | 'off'; branchId: number };
/** A day as in core.day_mark. `file…`: what the sheet said, only when choice = fixed; fileKind null = its cell was empty. */
export type SavedDay = DayFact & { choice: 'sheet' | 'machine' | 'fixed' | null; fileKind: string | null; fileBranchId: number | null; fileLateAt: string | null };
export type Question = {
  staffId: number;
  date: string;
  /** How the punches differ. null = they do not, only the saved day does. */
  why: MachineWhy | null;
  punches: PunchDay | null;
  /** The saved day, when this sheet changes it. */
  old: SavedDay | null;
  /** null = the cell is empty now. */
  sheet: DayFact | null;
};
export type Settled = {
  rows: SavedDay[];
  ask: Question[];
  /** Something has to be asked (again): a difference with the punches without an answer, or an answer to a day that is no question any more. */
  open: boolean;
  /** For monthChanges(): a day whose cell did not change is the same in both, whatever was chosen for it. */
  before: DayFact[];
  after: DayFact[];
};

const plain = (m: DayFact, choice: SavedDay['choice'] = null): SavedDay => ({ ...m, choice, fileKind: null, fileBranchId: null, fileLateAt: null });
const said = (o: SavedDay): Omit<Fact, 'gridBranchId'> | null =>
  o.choice !== 'fixed' ? o : o.fileKind === null ? null : { kind: o.fileKind, branchId: o.fileBranchId ?? o.gridBranchId, lateAt: o.fileLateAt };
/** The sheet says what is saved, or what it said when somebody chose something else. */
export const agrees = (o: SavedDay, m: DayFact) => sameFact(o, m) || (said(o) !== null && sameFact(said(o)!, m));
const fixed = (value: DayFact, sheet: DayFact | null): SavedDay => ({ ...value, choice: 'fixed', fileKind: sheet?.kind ?? null, fileBranchId: sheet?.branchId ?? null, fileLateAt: sheet?.lateAt ?? null });

/**
 * `old`: the saved days this sheet would replace. `sheet`: its days. `inFile`: the people in it; somebody who is not loses all days, without a choice.
 * A changed day without an answer follows the sheet: the caller asks for a yes to the whole month first.
 */
export function settle(x: { old: SavedDay[]; sheet: DayFact[]; punches: PunchDay[]; sent: ReadonlySet<string>; today: string; inFile: ReadonlySet<number>; choices: ReadonlyMap<string, Choice> }): Settled {
  const was = new Map(x.old.map((o) => [dayKey(o.staffId, o.date), o]));
  const now = new Map(x.sheet.map((m) => [dayKey(m.staffId, m.date), m]));
  const rows = new Map<string, SavedDay>();
  const changed = new Set<string>();
  const [before, after]: [DayFact[], DayFact[]] = [[], [...x.sheet]];
  for (const key of new Set([...was.keys(), ...now.keys()])) {
    const [o, m] = [was.get(key), now.get(key)];
    if (!o) {
      rows.set(key, plain(m!));
      continue;
    }
    if (m && said(o) && sameFact(said(o)!, m)) {
      rows.set(key, { ...o, gridBranchId: m.gridBranchId });
      before.push(m);
    } else if (m && sameFact(o, m)) {
      rows.set(key, plain(m, 'sheet')); // typed in the app, and now the sheet was corrected to the same
      before.push(m);
    } else if (!m && said(o) === null && x.inFile.has(o.staffId)) {
      rows.set(key, o); // the cell was empty then and still is
      before.push(o);
      after.push(o);
    } else {
      if (m) rows.set(key, plain(m));
      if (x.inFile.has(o.staffId)) changed.add(key);
      before.push(o);
    }
  }

  const diffs = new Map(machineDiffs([...rows.values()].filter((r) => r.choice === null), x.punches, x.sent, x.today).map((d) => [dayKey(d.staffId, d.date), d]));
  const punchOf = new Map(x.punches.map((p) => [dayKey(p.staffId, p.date), p]));
  const asked = new Set([...changed, ...diffs.keys()]);
  const ask = [...asked].map((key): Question => {
    const [o, m, d] = [was.get(key), now.get(key) ?? null, diffs.get(key)];
    const { staffId, date } = (m ?? o)!;
    return { staffId, date, why: d?.why ?? null, punches: punchOf.get(key) ?? null, old: changed.has(key) ? o! : null, sheet: m };
  });

  let open = [...diffs.keys()].some((key) => !x.choices.has(key));
  for (const [key, c] of x.choices) {
    const [o, m, d] = [was.get(key), now.get(key) ?? null, diffs.get(key)];
    if (!asked.has(key) || (c === 'machine' && !d) || (c === 'old' && !changed.has(key))) {
      if (c !== 'sheet') open = true; // never drop an answer without a word
      continue;
    }
    if (c === 'sheet') {
      if (d) rows.set(key, plain(m!, 'sheet'));
    } else if (c === 'machine') rows.set(key, plain(m!, 'machine'));
    else if (c === 'old') rows.set(key, o!.choice === 'machine' && m ? plain(m, 'machine') : fixed(o!, m));
    else {
      const { staffId, date, gridBranchId } = (m ?? o)!;
      const value: DayFact = { staffId, date, gridBranchId, kind: c.kind, branchId: c.kind === 'off' ? gridBranchId : c.branchId, lateAt: null };
      rows.set(key, m && sameFact(value, m) ? plain(m, 'sheet') : fixed(value, m));
    }
  }
  return { rows: [...rows.values()], ask, open, before, after };
}

type Typed = { kind: 'full' | 'half' | 'off' | 'absent'; branchId: number; at: string | null };

/** A day typed by hand ("Sửa"). `home`: the branch of the person that day. absent = no punch: what the sheet says is set aside. null = nothing to keep. */
export function typeDay(who: { staffId: number; date: string; home: number }, old: SavedDay | null, v: Typed): SavedDay | null {
  const o = old && said(old);
  const gridBranchId = old?.gridBranchId ?? who.home;
  const sheet: DayFact | null = o && { staffId: who.staffId, date: who.date, gridBranchId, kind: o.kind, branchId: o.branchId, lateAt: o.lateAt };
  if (v.kind === 'absent') return sheet && plain(sheet, 'machine');
  const value: DayFact = { staffId: who.staffId, date: who.date, gridBranchId, kind: v.kind, branchId: v.kind === 'off' ? gridBranchId : v.branchId, lateAt: v.at };
  return sheet && sameFact(value, sheet) ? plain(sheet, 'sheet') : fixed(value, sheet);
}

/** "Bỏ sửa": what the sheet said, or null when it said nothing. */
export function untypeDay(old: SavedDay): SavedDay | null {
  const o = said(old);
  return o && plain({ staffId: old.staffId, date: old.date, gridBranchId: old.gridBranchId, kind: o.kind, branchId: o.branchId, lateAt: o.lateAt });
}

/** What a saved day counts for: with "Theo máy" the punches say it, and no punch is no working day. */
export function counted(r: SavedDay, punch: PunchDay | undefined): { kind: string; branchId: number } | null {
  if (r.choice !== 'machine') return r;
  return punch ? { kind: 'full', branchId: punch.branchId } : null;
}
