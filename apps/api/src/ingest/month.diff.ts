// What a month sent again would change, person by person, so that somebody can look at it and say yes.
export type Fact = { kind: string; branchId: number; gridBranchId: number; lateAt: string | null };
export type DayFact = Fact & { staffId: number; date: string };
/** Texts as in the grid: 1 · 0,5 · OFF · 07:35 · the code of another branch. null = nothing on that day. */
export type MonthChange = {
  /** Below 0: a new person, minus the Excel row. */
  staffId: number;
  name: string;
  /** added: had no day in this month yet. removed: not in the file any more. */
  kind: 'added' | 'changed' | 'removed';
  days: { date: string; from: string | null; to: string | null }[];
};

/** Two grids that say the same about a day: at work at the same branch in the same way, or both a day off. */
export const sameFact = (x: Omit<Fact, 'gridBranchId'>, y: Omit<Fact, 'gridBranchId'>) => x.kind === y.kind && (x.kind === 'off' || (x.branchId === y.branchId && x.lateAt === y.lateAt));

/** `base`: the branch of the row, where "1" means at work there. */
export const factText = (f: Fact, base: number, codeOf: (branchId: number) => string) => (f.kind === 'off' ? 'OFF' : f.kind === 'half' ? '0,5' : f.branchId !== base ? codeOf(f.branchId) : (f.lateAt ?? '1'));

/** `before`: the saved days that would be replaced. `after`: the days that would be saved. */
export function monthChanges(before: DayFact[], after: DayFact[], nameOf: (staffId: number) => string, codeOf: (branchId: number) => string): MonthChange[] {
  const byPerson = (list: DayFact[]) => {
    const m = new Map<number, Map<string, DayFact>>();
    for (const x of list) m.set(x.staffId, (m.get(x.staffId) ?? new Map<string, DayFact>()).set(x.date, x));
    return m;
  };
  const [was, now] = [byPerson(before), byPerson(after)];
  return [...new Set([...was.keys(), ...now.keys()])].flatMap((staffId) => {
    const [o, n] = [was.get(staffId), now.get(staffId)];
    const days = [...new Set([...(o?.keys() ?? []), ...(n?.keys() ?? [])])].sort().flatMap((date) => {
      const [from, to] = [o?.get(date), n?.get(date)];
      if (from && to && sameFact(from, to)) return [];
      const base = (to ?? from)!.gridBranchId;
      const text = (f: Fact | undefined) => (f ? factText(f, base, codeOf) : null);
      return [{ date, from: text(from), to: text(to) }];
    });
    return days.length ? [{ staffId, name: nameOf(staffId), kind: !o ? ('added' as const) : !n ? ('removed' as const) : ('changed' as const), days }] : [];
  });
}
