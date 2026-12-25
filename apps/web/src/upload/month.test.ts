import { describe, expect, it } from 'vitest';
import type { Branch, Staff } from '../catalog/catalog';
import { askBranches, clash, compareGroups, dateOffers, firstAnswers, guessBranch, likely, moveOffers, NEW, NO_ANSWERS, notInGrid, openQuestions, personOf, workOf, workText, type MonthPreview, type MonthRow } from './month';

const row = (n: number, x: Partial<MonthRow>): MonthRow => ({ row: n, code: `NV${n}`, name: null, branch: '11 MẪU', note: null, marks: ['1', '1', 'OFF'], staffId: n, homes: [1], startDate: null, endDate: null, ...x });
const p: MonthPreview = {
  kind: 'month', sheets: ['T10'], sheet: 'T10', month: '2026-10', days: 31,
  rows: [row(6, {}), row(7, { marks: ['777', '1', '07:35'] }), row(8, { code: null, staffId: null, homes: [], branch: '22 Mẫu', startDate: '2026-10-12', endDate: '2026-10-17' }), row(9, { homes: [5] })],
  texts: [{ text: '11 MẪU', cells: 0, branchId: 1 }, { text: '777', cells: 1, branchId: null }, { text: '22 Mẫu', cells: 0, branchId: null }],
};
const person = (id: number, x: Partial<Staff> = {}): Staff => ({ id, code: `NV${id}`, name: `Người ${id}`, branch: { id: 1, code: 'CN01', name: '' }, next: null, startDate: null, endDate: null, aliases: [], moves: [], canDelete: false, ...x });

describe('month review', () => {
  it('asks for unknown branches, rows without a person, and a code listed at another branch', () => {
    expect(askBranches(p, NO_ANSWERS)).toEqual([{ text: '777', cells: 1, own: false }, { text: '22 Mẫu', cells: 0, own: true }]);
    expect(personOf(p, NO_ANSWERS, p.rows[3])).toBeUndefined();
    expect(openQuestions(p, NO_ANSWERS)).toBe(4);
  });

  it('a first upload: the branch is asked first, then whether the code is still the same person', () => {
    const q = { ...p, rows: [p.rows[3]], texts: [{ text: '11 MẪU', cells: 0, branchId: null }] };
    expect(personOf(q, NO_ANSWERS, q.rows[0])).toBe(9);
    expect(openQuestions(q, NO_ANSWERS)).toBe(1);
    expect(openQuestions(q, { ...NO_ANSWERS, branches: { '11 MẪU': 1 } })).toBe(1);
    expect(openQuestions(q, { ...NO_ANSWERS, branches: { '11 MẪU': 5 } })).toBe(0);
  });

  it('a row left out takes its branch question with it; a mark can be left out, the branch of a row cannot', () => {
    expect(openQuestions(p, { ...NO_ANSWERS, branches: { '777': null }, people: { 8: null, 9: 9 } })).toBe(0);
    expect(openQuestions(p, { ...NO_ANSWERS, branches: { '777': null, '22 MẪU': null }, people: { 8: 5, 9: 9 } })).toBe(1);
  });

  it('two rows for one person on the same day', () => {
    expect(clash(p, { ...NO_ANSWERS, people: { 8: 6 } })).toEqual({ staffId: 6, rows: [6, 8] });
    expect(clash(p, NO_ANSWERS)).toBeNull();
  });

  it('offers dates only when the staff list does not have them', () => {
    const a = { ...NO_ANSWERS, people: { 8: 5 }, branches: { '22 MẪU': 2 } };
    expect(dateOffers(p, a, [person(5)])).toEqual([]); // only helps at 22 Mẫu
    expect(dateOffers(p, a, [person(5, { branch: { id: 2, code: 'CN02', name: '' } })])).toMatchObject([{ startDate: '2026-10-12', endDate: '2026-10-17' }]);
    expect(dateOffers(p, a, [person(5, { startDate: '2026-10-12', endDate: '2026-10-17' })])).toEqual([]);
  });

  it('a new person: only the name is missing', () => {
    const q = { ...p, rows: [row(6, { staffId: null, homes: [], code: 'NV600' })], texts: [p.texts[0]] };
    const a = firstAnswers(q);
    expect(a.newPeople[6]).toEqual({ name: '', code: 'NV600' });
    expect(openQuestions(q, a)).toBe(1);
    expect(openQuestions(q, { ...a, newPeople: { 6: { name: 'Lan', code: '' } } })).toBe(0);
    expect(firstAnswers(p).people[8]).toBeUndefined(); // no code: someone new, or a person with a temporary code from last month
  });

  const days = (f: (d: number) => string) => Array.from({ length: 31 }, (_, i) => f(i + 1));
  const helped = (marks: string[]) => ({ ...p, rows: [row(6, { marks })], texts: [p.texts[0], { text: 'PVĐ', cells: 1, branchId: 10 }] });

  it('a week of helping out is never asked about; two weeks until the end may be a move', () => {
    const staff = [person(6)];
    expect(moveOffers(helped(days((d) => (d > 4 && d < 12 ? 'PVĐ' : '1'))), NO_ANSWERS, staff)).toEqual([]);
    expect(moveOffers(helped(days((d) => (d > 24 ? 'PVĐ' : '1'))), NO_ANSWERS, staff)).toEqual([]);
    const long = helped(days((d) => (d < 14 ? '1' : d === 20 ? 'OFF' : 'PVĐ')));
    expect(moveOffers(long, NO_ANSWERS, staff)).toEqual([{ row: 6, name: 'Người 6', branchId: 10, date: '2026-10-14' }]);
    expect(moveOffers(long, NO_ANSWERS, [person(6, { branch: { id: 10, code: 'CN10', name: '' } })])).toEqual([]);
    expect(moveOffers(long, { ...NO_ANSWERS, people: { 6: NEW }, newPeople: { 6: { name: 'Lan', code: '' } } }, [])).toMatchObject([{ name: 'Lan' }]);
  });

  it('someone who helped is in the grids of both branches: fine when they agree', () => {
    const q = (there: string) => ({ ...p, rows: [row(6, { marks: ['PVĐ', '1'] }), row(9, { staffId: 6, homes: [1], branch: 'PVĐ', marks: [there, ''], startDate: null })], texts: [p.texts[0], { text: 'PVĐ', cells: 1, branchId: 10 }] });
    const a = { ...NO_ANSWERS, people: { 9: 6 } };
    expect(clash(q('1'), a)).toBeNull();
    expect(clash(q('OFF'), a)).toEqual({ staffId: 6, rows: [6, 9] });
  });

  const shops = [['CN01', '394 Nguyễn Chí Thanh'], ['CN04', '126C Trần Bình Trọng'], ['CN05', '702 Nguyễn Đình Chiểu'], ['CN14', '900 Tỉnh Lộ 10'], ['CN15', '513 Phạm Văn Đồng'], ['CN20', '1226 Tỉnh Lộ 10'], ['CN21', '398 Lê Quang Định'], ['CN22', '75 Ký Con']].map(([code, street], i) => ({ id: i + 1, code, name: `Tay Ga · ${street}` }) as Branch);

  it.each([['702', 'CN05'], ['398 LQĐ', 'CN21'], ['394 nct', 'CN01'], ['126', 'CN04'], ['PVĐ', 'CN15'], ['Phạm Văn Đồng', 'CN15'], ['702 LQĐ', undefined], ['26', undefined], ['KC', undefined], ['Tỉnh Lộ 10', undefined], ['', undefined], ['Phép', undefined]])('guesses the branch of "%s": %s', (text, code) => {
    expect(shops.find((b) => b.id === guessBranch(text, shops))?.code).toBe(code);
  });

  it('a file sent again: the person with a temporary code is suggested, the one from this file first', () => {
    const q = { ...p, rows: [row(6, {}), row(8, { code: null, staffId: null, homes: [], marks: ['', '1', '1'] })], texts: [p.texts[0]] };
    const temp = (id: number, x: Partial<Staff>) => person(id, { code: `TAM00${id}`, ...x });
    const staff = [person(6), temp(1, { startDate: '2026-09-05' }), temp(2, { startDate: '2026-10-02' }), temp(3, { branch: { id: 2, code: 'CN02', name: '' } }), temp(4, { branch: { id: 2, code: 'CN02', name: '' }, moves: [{ date: '2026-10-20', fromBranch: 'CN01' }] }), person(5)];
    const at = [{ id: 1, code: 'CN01' }] as Branch[];
    expect(likely(q, NO_ANSWERS, q.rows[1], staff, at).map((s) => s.id)).toEqual([2, 1, 4]);
    const typed = (name: string) => likely(q, { ...NO_ANSWERS, people: { 8: NEW }, newPeople: { 8: { name, code: '' } } }, q.rows[1], staff, at).map((s) => s.id);
    expect(typed('nguoi 5')).toEqual([5]); // the same name
    expect(typed('Lan')).toEqual([]);
    expect(typed('Người 6')).toEqual([]); // already another row
  });

  it('what to look at first: lost công, then edits, then new people; days added for everybody are one line', () => {
    const d = (n: number, from: string | null, to: string | null) => ({ date: `2026-10-${n}`, from, to });
    const g = compareGroups([
      { staffId: 1, name: 'A', kind: 'changed', days: [d(11, '1', 'OFF'), d(12, null, '1'), d(13, null, '1')] },
      { staffId: 2, name: 'B', kind: 'changed', days: [d(12, null, '1'), d(13, null, 'OFF')] },
      { staffId: -8, name: 'C', kind: 'added', days: [d(12, null, '0,5')] },
      { staffId: 3, name: 'D', kind: 'removed', days: [d(11, '1', null), d(12, 'CN05', null), d(13, 'OFF', null), d(14, '0,5', null)] },
    ]);
    expect(g.edited).toEqual([{ staffId: 1, name: 'A', kind: 'changed', days: [d(11, '1', 'OFF')] }]);
    expect(g.filled).toEqual([{ days: '12/10 đến 13/10', names: ['A', 'B'] }]);
    expect([g.added.length, workOf(g.removed[0].days, 'from')]).toEqual([1, 2.5]);
  });

  it('one total, as in the month report', () => {
    expect(workText({ work: 211.5, elsewhere: 50 })).toBe('261,5 công (50 ở chi nhánh khác)');
    expect(workText({ work: 20, elsewhere: 0 })).toBe('20 công');
  });

  it('names people of the branch whom the grid leaves out, not those who left before', () => {
    expect(notInGrid(p, NO_ANSWERS, [person(6), person(20), person(21, { endDate: '2026-09-30' }), person(22, { branch: { id: 3, code: 'CN03', name: '' } })]).map((s) => s.id)).toEqual([20]);
  });
});
