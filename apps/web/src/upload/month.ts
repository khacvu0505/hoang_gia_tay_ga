// Bảng công tháng: types, API calls, and which questions the review still has to ask.
import { api } from '../api';
import { isTempCode, type Branch, type Staff } from '../catalog/catalog';
import { dayRanges } from '../dashboard/month';
import { addressOf, fold } from '../text';

export type MonthRow = {
  row: number; // in Excel
  code: string | null;
  name: string | null;
  branch: string;
  note: string | null;
  marks: string[]; // by day: '1' | '0,5' | 'OFF' | 'NV' | '07:35' | a branch as written | ''
  staffId: number | null;
  homes: number[]; // branches the staff list has for this person on these days
  startDate: string | null;
  endDate: string | null;
};
export type MonthPreview = {
  kind: 'month';
  sheets: string[];
  sheet: string | null;
  month: string | null; // YYYY-MM
  days: number;
  rows: MonthRow[];
  texts: { text: string; cells: number; branchId: number | null }[];
};
export type MonthResult = { fileId: number; month: string; people: number; added: number; moved: number; leftOut: number; work: number; elsewhere: number; off: number; summary: { from: string; to: string } | { error: string } };

/** What the file would change in a month that is already there (`month.diff.ts` in the API). Below 0: a new person, minus the Excel row. */
export type MonthChange = { staffId: number; name: string; kind: 'added' | 'changed' | 'removed'; days: { date: string; from: string | null; to: string | null }[] };

/** Behind a changed day, in the list and in the grid. See-through, so the same three work on the light and the dark theme (the theme's own are too pale to spot). */
export const changeColor = (d: { from: string | null; to: string | null }) => (d.to === null ? 'rgba(229, 57, 53, .30)' : d.from === null ? 'rgba(46, 175, 95, .30)' : 'rgba(255, 190, 0, .42)');

/** Công of the days before or after: a day off is 0, half a day 0,5. */
export const workOf = (days: MonthChange['days'], side: 'from' | 'to') => days.reduce((n, d) => n + (d[side] === null || d[side] === 'OFF' ? 0 : d[side] === '0,5' ? 0.5 : 1), 0);

/**
 * In the order a person should look. A month sent again halfway mostly has more days for everybody: those are one line,
 * so they do not hide the days that were really edited.
 */
export function compareGroups(changes: MonthChange[]) {
  const edited = changes.filter((c) => c.kind === 'changed').map((c) => ({ ...c, days: c.days.filter((d) => d.from !== null) })).filter((c) => c.days.length);
  const filled = new Map<string, string[]>();
  for (const c of changes) {
    const fresh = c.kind === 'changed' ? c.days.filter((d) => d.from === null).map((d) => d.date) : [];
    if (fresh.length) filled.set(dayRanges(fresh), [...(filled.get(dayRanges(fresh)) ?? []), c.name]);
  }
  return { removed: changes.filter((c) => c.kind === 'removed'), edited, added: changes.filter((c) => c.kind === 'added'), filled: [...filled].map(([days, names]) => ({ days, names })) };
}

/** A person who is not in the staff list yet; typed in the row. Real ids start at 1. */
export const NEW = 0;
/** undefined = not answered yet; null = leave it out. */
export type Answers = { branches: Record<string, number | null | undefined>; people: Record<number, number | null | undefined>; newPeople: Record<number, { name: string; code: string }>; moves: number[]; starts: number[]; ends: number[] };
export const NO_ANSWERS: Answers = { branches: {}, people: {}, newPeople: {}, moves: [], starts: [], ends: [] };

/** A code nobody has is most likely someone new: only the name is left to type. */
export function firstAnswers(p: MonthPreview): Answers {
  const fresh = p.rows.filter((r) => r.staffId === null && r.code !== null);
  return { ...NO_ANSWERS, people: Object.fromEntries(fresh.map((r) => [r.row, NEW])), newPeople: Object.fromEntries(fresh.map((r) => [r.row, { name: r.name ?? '', code: r.code!.replace(/\s/g, '') }])) };
}

/**
 * The branch a text most likely means, by its address: "702" → 702 Nguyễn Đình Chiểu, "398 LQĐ" → 398 Lê Quang Định, "PVĐ" → 513 Phạm Văn Đồng.
 * Only when exactly one branch fits; a person still looks at it.
 */
export function guessBranch(text: string, branches: Branch[]): number | null {
  const words = fold(text).split(/\s+/).filter(Boolean);
  const number = /^\d+[a-z]?$/.test(words[0] ?? '') ? words.shift()! : null;
  const street = words.join(' ');
  if (!number && !/^[a-z]{3,}$/.test(street) && words.length < 2) return null; // two letters could be any note
  const fits = branches.filter((b) => {
    const [first, ...rest] = fold(addressOf(b.name)).split(/\s+/);
    if (number && first !== number && !(/\d$/.test(number) && first.replace(/[a-z]$/, '') === number)) return false;
    return !street || rest.join(' ') === street || rest.map((w) => w[0]).join('') === street;
  });
  return fits.length === 1 ? fits[0].id : null;
}
export function guessBranches(p: MonthPreview, branches: Branch[]): Record<string, number> {
  return Object.fromEntries(p.texts.filter((t) => t.branchId === null).flatMap((t) => { const id = guessBranch(t.text, branches); return id === null ? [] : [[markKey(t.text), id]]; }));
}

/** Same comparison as the API: "11 mẫu" is "11 MẪU". */
export const markKey = (text: string) => text.normalize('NFC').trim().replace(/\s+/g, ' ').toUpperCase();
/** The same total as the month report: days at other branches are công too. */
export const workText = (x: { work: number; elsewhere: number }) =>
  `${(x.work + x.elsewhere).toLocaleString('vi-VN')} công${x.elsewhere ? ` (${x.elsewhere.toLocaleString('vi-VN')} ở chi nhánh khác)` : ''}`;
export const monthText = (month: string) => month.split('-').reverse().join('/');
export const isPlain = (mark: string) => ['', '1', '0,5', 'OFF', 'NV'].includes(mark) || /^\d{2}:\d{2}$/.test(mark);

export function branchIdOf(p: MonthPreview, a: Answers, text: string): number | null | undefined {
  const key = markKey(text);
  return p.texts.find((t) => markKey(t.text) === key)?.branchId ?? a.branches[key];
}

/** The branch the staff list has for this code, when it is not the branch of the row: codes are given out again, so it may be someone else now. */
export function listedAt(p: MonthPreview, a: Answers, r: MonthRow): number | null {
  const own = branchIdOf(p, a, r.branch);
  return own && r.homes.length > 0 && !r.homes.includes(own) ? r.homes[0] : null;
}

/** The person of a row: what was chosen, else what the code says. A code listed at another branch waits for a yes. */
export function personOf(p: MonthPreview, a: Answers, r: MonthRow): number | null | undefined {
  const chosen = a.people[r.row];
  if (chosen === NEW && !a.newPeople[r.row]?.name.trim()) return undefined; // the name is still missing
  return chosen !== undefined ? chosen : r.staffId !== null && listedAt(p, a, r) === null ? r.staffId : undefined;
}
export const askPerson = (p: MonthPreview, a: Answers, r: MonthRow) => r.staffId === null || listedAt(p, a, r) !== null;

/**
 * People already in the list who may be this row, best first: the same name, then someone with a temporary code at this branch (the first
 * day the same = most likely saved from this very file). Without this, sending a file again would make a second person.
 */
export function likely(p: MonthPreview, a: Answers, r: MonthRow, staff: Staff[], branches: Branch[]): Staff[] {
  const typed = fold(a.people[r.row] === NEW ? (a.newPeople[r.row]?.name ?? '') : (r.name ?? ''));
  const others = new Set(p.rows.filter((x) => x.row !== r.row).map((x) => personOf(p, a, x)));
  const free = staff.filter((s) => !others.has(s.id));
  const named = typed ? free.filter((s) => fold(s.name) === typed) : [];
  if (typed || r.staffId !== null) return named.slice(0, 3);
  const own = branches.find((b) => b.id === branchIdOf(p, a, r.branch))?.code;
  const first = r.marks.findIndex((m) => m !== '' && m !== 'NV');
  const day = `${p.month}-${String(first + 1).padStart(2, '0')}`;
  return free
    .filter((s) => isTempCode(s.code) && (s.branch.code === own || s.moves.some((m) => m.fromBranch === own)))
    .sort((x, y) => Number(y.startDate === day) - Number(x.startDate === day) || x.code.localeCompare(y.code))
    .slice(0, 3);
}

/** Texts nobody knows yet, in rows that are kept. `own`: it is the branch of a row, so it must be a branch. */
export function askBranches(p: MonthPreview, a: Answers): { text: string; cells: number; own: boolean }[] {
  const kept = p.rows.filter((r) => personOf(p, a, r) !== null);
  return p.texts
    .filter((t) => t.branchId === null)
    .map((t) => {
      const key = markKey(t.text);
      return { text: t.text, cells: kept.reduce((n, r) => n + r.marks.filter((m) => !isPlain(m) && markKey(m) === key).length, 0), own: kept.some((r) => markKey(r.branch) === key) };
    })
    .filter((t) => t.own || t.cells > 0);
}

/** How many answers are still missing; 0 = it can be saved. */
export function openQuestions(p: MonthPreview, a: Answers): number {
  return askBranches(p, a).filter((t) => { const x = a.branches[markKey(t.text)]; return x === undefined || (t.own && x === null); }).length + p.rows.filter((r) => personOf(p, a, r) === undefined).length;
}

/** Where and how the person worked that day, the same words for "1" at the branch and for its name in another grid. */
const factOf = (p: MonthPreview, a: Answers, r: MonthRow, mark: string) => (mark === 'OFF' ? mark : isPlain(mark) ? `${mark}@${branchIdOf(p, a, r.branch)}` : `1@${branchIdOf(p, a, mark)}`);

/** The first two rows given to one person on the same day: one of the answers is wrong. Two branches that say the same (someone helped there) are fine. */
export function clash(p: MonthPreview, a: Answers): { staffId: number; rows: [number, number] } | null {
  const seen = new Map<string, { row: number; own: number | null | undefined; fact: string }>();
  for (const r of p.rows) {
    const id = personOf(p, a, r);
    if (!id) continue;
    for (const [i, m] of r.marks.entries()) {
      if (m === '' || m === 'NV') continue;
      const before = seen.get(`${id}|${i}`);
      const now = { row: r.row, own: branchIdOf(p, a, r.branch), fact: factOf(p, a, r, m) };
      if (before && (before.own === now.own || before.fact !== now.fact)) return { staffId: id, rows: [before.row, r.row] };
      seen.set(`${id}|${i}`, now);
    }
  }
  return null;
}

/** First and last working days the grid shows and the staff list does not have. */
export function dateOffers(p: MonthPreview, a: Answers, staff: Staff[]): { row: MonthRow; person: Staff; startDate: string | null; endDate: string | null }[] {
  return p.rows.flatMap((row) => {
    const person = staff.find((s) => s.id === personOf(p, a, row));
    // A row in the grid of a branch the person only helps at says nothing about the first or last working day.
    const own = branchIdOf(p, a, row.branch);
    if (!person || (person.branch.id !== own && !row.homes.includes(own ?? 0))) return [];
    const startDate = row.startDate && (person.startDate === null || person.startDate < row.startDate) && (person.endDate === null || person.endDate >= row.startDate) ? row.startDate : null;
    const endDate = row.endDate && (person.endDate === null || person.endDate > row.endDate) && (!person.next || person.next.date <= row.endDate) ? row.endDate : null;
    return startDate || endDate ? [{ row, person, startDate, endDate }] : [];
  });
}

const MOVE_DAYS = 14;
/**
 * Rows at one other branch until the end of the row, for two weeks or more: moved there for good, or a long help? Only a person knows.
 * Shorter is helping out and is not asked. Same rule as `longStay` in the API.
 */
export function moveOffers(p: MonthPreview, a: Answers, staff: Staff[]): { row: number; name: string; branchId: number; date: string }[] {
  return p.rows.flatMap((r) => {
    const id = personOf(p, a, r);
    if (id === null || id === undefined || !p.month) return [];
    let i = r.marks.length - 1;
    while (i >= 0 && r.marks[i] === '') i--;
    const last = i;
    let from = -1;
    let at: number | null = null;
    for (; i >= 0; i--) {
      const m = r.marks[i];
      if (m === 'OFF') continue;
      const b = isPlain(m) ? null : branchIdOf(p, a, m);
      if (!b || (at !== null && b !== at)) break;
      at = b;
      from = i;
    }
    if (at === null || last - from + 1 < MOVE_DAYS) return [];
    const date = `${p.month}-${String(from + 1).padStart(2, '0')}`;
    if (id === NEW) return branchIdOf(p, a, r.branch) === at ? [] : [{ row: r.row, name: a.newPeople[r.row].name.trim(), branchId: at, date }];
    const s = staff.find((x) => x.id === id);
    return !s || s.next || s.branch.id === at || s.moves.some((m) => m.date >= date) ? [] : [{ row: r.row, name: s.name, branchId: at, date }];
  });
}

/** People of the same branches, working that month by today's staff list, whom the grid does not name. */
export function notInGrid(p: MonthPreview, a: Answers, staff: Staff[]): Staff[] {
  if (!p.month) return [];
  const [from, to] = [`${p.month}-01`, `${p.month}-${String(p.days).padStart(2, '0')}`];
  const kept = p.rows.filter((r) => personOf(p, a, r) !== null);
  const ids = new Set(kept.map((r) => personOf(p, a, r)));
  const branches = new Set(kept.map((r) => branchIdOf(p, a, r.branch)));
  return staff.filter((s) => branches.has(s.branch.id) && !ids.has(s.id) && (s.startDate === null || s.startDate <= to) && (s.endDate === null || s.endDate >= from));
}

const formOf = (file: File, fields: Record<string, string | undefined>) => {
  const form = new FormData();
  form.append('file', file);
  for (const [k, v] of Object.entries(fields)) if (v) form.append(k, v);
  return form;
};
export const previewMonth = (file: File, sheet?: string, month?: string) => api<MonthPreview>('/uploads/preview', { method: 'POST', body: formOf(file, { sheet, month }) });
export function saveMonth(file: File, p: MonthPreview, a: Answers, replace: boolean) {
  const isNew = (row: string) => a.people[+row] === NEW;
  const people = Object.fromEntries(Object.entries(a.people).filter(([row]) => !isNew(row)));
  const newPeople = Object.fromEntries(Object.entries(a.newPeople).filter(([row]) => isNew(row)));
  const answers = JSON.stringify({ sheet: p.sheet, month: p.month, ...a, people, newPeople, replace }); // what is undefined is not sent
  return api<MonthResult>('/uploads/month', { method: 'POST', body: formOf(file, { answers }) });
}
