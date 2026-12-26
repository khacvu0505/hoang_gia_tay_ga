// Uses a fake Prisma: these tests never touch a database. The file is made up (test/fixtures/month-grid.xlsx).
import { readFileSync } from 'node:fs';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { ErrorsService } from '../errors/errors.service.js';
import type { SummaryService } from '../summary/summary.service.js';
import { parseAnswers } from './month.answers.js';
import { longStay, MonthService, workDays } from './month.service.js';

const FILE = readFileSync(new URL('../../test/fixtures/month-grid.xlsx', import.meta.url));
const PUNCHES = readFileSync(new URL('../../test/fixtures/date-cells.xlsx', import.meta.url));
const d = (s: string) => new Date(`${s}T00:00:00Z`);
type Old = { staffId: number; date: Date; kind: string; branchId: number; gridBranchId: number; lateAt: string | null; choice?: string | null; fileKind?: string | null; fileId?: number | null };
type PunchDay = { staffId: number; date: string; branchId: number; in: string | null; out: string | null };

function make(opts: { old?: Old[]; punches?: PunchDay[]; sent?: { branchId: number; date: string }[]; temp?: string; four?: string; one?: string; used?: string[]; aliases?: { kind: string; code: string; staffId: number | null; branchId: number | null }[] } = {}) {
  const calls = { files: [] as any[], raw: [] as any[], marks: [] as any[], deleted: [] as any[], names: [] as any[], staff: [] as any[], added: [] as any[], moves: [] as any[], retried: [] as string[], rebuild: [] as string[][], transaction: 0 };
  const person = (id: number, code: string, branchId: number) => ({ id, code, name: `Người ${id}`, branchId, startDate: null, endDate: null, moves: [] });
  const tx = {
    $executeRaw: async () => 1,
    $queryRaw: async (sql: readonly string[]) => (sql.join('').includes('DISTINCT') ? (opts.sent ?? []) : (opts.punches ?? [])),
    uploadFile: { create: async ({ data }: any) => (calls.files.push(data), { id: 7 }) },
    attendanceRow: { createMany: async ({ data }: any) => void calls.raw.push(...data) },
    codeAlias: { createMany: async ({ data }: any) => void calls.names.push(...data) },
    staff: { update: async (x: any) => void calls.staff.push(x), findMany: async () => [...(opts.used ?? ['NV901']).map((code) => ({ code })), ...(opts.temp ? [{ code: opts.temp }] : [])], create: async ({ data }: any) => (calls.added.push(data), { id: 100 + calls.added.length }) },
    staffMove: { create: async ({ data }: any) => void calls.moves.push(data) },
    dayMark: {
      findMany: async () => (opts.old ?? []).map((o) => ({ fileId: 3, choice: null, fileKind: null, fileBranchId: null, fileLateAt: null, ...o })),
      deleteMany: async ({ where }: any) => void calls.deleted.push(where),
      createMany: async ({ data }: any) => void calls.marks.push(...data),
    },
  };
  const prisma = {
    staff: { findMany: async () => [person(1, opts.one ?? 'NV901', 1), person(2, 'NV902', 1), person(3, 'NV903', 9), person(4, opts.four ?? 'NV904', 1)] },
    branch: { findMany: async () => [{ id: 1, code: 'CN01' }, { id: 2, code: 'CN02' }, { id: 3, code: 'CN03' }, { id: 9, code: 'CN09' }] },
    codeAlias: { findMany: async () => opts.aliases ?? [] },
    typeWord: { findMany: async () => [] },
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => (calls.transaction++, fn(tx)),
  };
  const summary = {
    rebuild: async (from: string, to: string) => void calls.rebuild.push([from, to]),
    rebuildData: async (from: string) => void calls.rebuild.push([from]),
  };
  const errors = { retry: async (_: string, code: string) => void calls.retried.push(code) };
  return { service: new MonthService(prisma as unknown as PrismaService, summary as unknown as SummaryService, errors as unknown as ErrorsService), calls };
}
const ALL = { branches: { '11 mẫu': 1, '22 MẪU': 2, '777': 3, 'PVĐ': 3 }, people: { 8: 4 } };
const answers = (x: object = {}) => parseAnswers(JSON.stringify({ ...ALL, ...x }));

beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-12-25T05:00:00Z'), toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

describe('MonthService.preview', () => {
  it('shows the grid and what nobody knows yet; saves nothing', async () => {
    const { service, calls } = make({ aliases: [{ kind: 'branch', code: '11 mẫu', staffId: null, branchId: 1 }] });
    const p = (await service.preview(FILE))!;
    expect(p).toMatchObject({ kind: 'month', sheet: 'Chấm công T10', month: '2026-10', days: 31 });
    expect(p.rows.map((r) => [r.row, r.staffId])).toEqual([[6, 1], [7, 2], [8, null], [9, 3]]);
    expect(p.rows[1].marks.slice(0, 12)).toEqual(['777', '777', ...Array(9).fill('1'), '07:35']);
    expect(p.rows[2]).toMatchObject({ startDate: '2026-10-12', endDate: '2026-10-17' });
    expect(p.texts).toEqual([{ text: '11 MẪU', cells: 0, branchId: 1 }, { text: '777', cells: 2, branchId: null }, { text: '22 Mẫu', cells: 0, branchId: null }, { text: 'PVĐ', cells: 28, branchId: null }]);
    expect(calls.transaction).toBe(0);
  });

  it('says at which branch the staff list has each person', async () => {
    expect((await make().service.preview(FILE))!.rows.map((r) => r.homes)).toEqual([[1], [1], [], [9]]);
  });

  it('a file of punches or a CSV is not for here', async () => {
    const { service } = make();
    expect(await service.preview(PUNCHES)).toBeNull();
    expect(await service.preview(Buffer.from('a,b'))).toBeNull();
  });
});

describe('MonthService.save', () => {
  it('one mark per person per day, then the whole month is rebuilt', async () => {
    const { service, calls } = make();
    const res = await service.save('t10.xlsx', FILE, answers(), { userId: 5 });
    expect(res).toEqual({ fileId: 7, month: '2026-10', people: 4, added: 0, moved: 0, leftOut: 0, work: 29.5 + 29 + 6 + 3, elsewhere: 30, off: 1, byMachine: 0, byHand: 0, summary: { from: '2026-10-01', to: '2026-10-31' } });
    expect(calls.files[0]).toMatchObject({ kind: 'month_grid', uploadedBy: 5, rowCount: 4 });
    const mark = (staffId: number, date: string) => calls.marks.find((m) => m.staffId === staffId && m.date.getTime() === d(date).getTime());
    expect(mark(1, '2026-10-05')).toMatchObject({ kind: 'off', branchId: 1, gridBranchId: 1 });
    expect(mark(1, '2026-10-09')).toMatchObject({ kind: 'half' });
    expect(mark(2, '2026-10-01')).toMatchObject({ kind: 'full', branchId: 3, gridBranchId: 1 });
    expect(mark(2, '2026-10-12')).toMatchObject({ kind: 'full', lateAt: '07:35' });
    expect(mark(4, '2026-10-11')).toBeUndefined();
    expect(mark(4, '2026-10-18')).toBeUndefined();
    expect(Object.fromEntries(calls.names.map((n) => [n.code, n.branchId]))).toEqual({ '11 MẪU': 1, '22 Mẫu': 2, '777': 3, PVĐ: 3 });
    expect(calls.staff).toEqual([]); // dates only with a yes
    expect(calls.rebuild).toEqual([['2026-10-01', '2026-10-31']]);
  });

  it('writes down the first and last working day only for the ticked rows', async () => {
    const { service, calls } = make();
    await service.save('t10.xlsx', FILE, answers({ starts: [8, 6], ends: [8] }), { userId: 5 });
    expect(calls.staff).toEqual([{ where: { id: 4 }, data: { startDate: d('2026-10-12'), endDate: d('2026-10-17') } }]);
    expect(calls.rebuild).toEqual([['2026-10-01', '2026-10-31'], ['0001-01-01']]);
  });

  it('a row or a mark can be left out on purpose, and stays in the raw copy', async () => {
    const { service, calls } = make();
    const res = await service.save('t10.xlsx', FILE, answers({ people: { 8: null }, branches: { ...ALL.branches, '777': null } }), { userId: 5 });
    expect(res).toMatchObject({ people: 3, leftOut: 1, elsewhere: 28 });
    expect(calls.raw[2].payload).toMatchObject({ 'Nhân viên': 'Không nhập', d12: '1', d18: 'NV' });
    expect(calls.names.map((n) => n.code)).not.toContain('777');
  });

  it.each([
    ['a row without a person', { people: {} }, 'Dòng 8: chưa rõ là nhân viên nào.'],
    ['a mark nobody explained', { branches: { '11 MẪU': 1, '22 MẪU': 2, PVĐ: 3 } }, 'Chưa rõ "777" là gì.'],
    ['a branch nobody explained', { branches: { '11 MẪU': 1, 777: 3, PVĐ: 3 } }, 'Dòng 9: chưa rõ là chi nhánh nào.'],
    ['two rows for one person on the same day', { people: { 8: 1 } }, 'có hai dòng cùng ghi ngày 12/10/2026'],
    ['a branch that does not exist', { branches: { ...ALL.branches, '777': 99 } }, 'Không tìm thấy chi nhánh này.'],
  ])('%s: refused, nothing saved', async (_, x, message) => {
    const { service, calls } = make();
    await expect(service.save('t10.xlsx', FILE, answers(x), { userId: 5 })).rejects.toThrow(message);
    expect(calls.transaction).toBe(0);
  });

  it('a month that is already there: first says what changes, replaces only after a yes', async () => {
    const same = { staffId: 1, date: d('2026-10-01'), kind: 'full', branchId: 1, gridBranchId: 1, lateAt: null };
    const old = [same, { ...same, date: d('2026-10-05') }, { ...same, staffId: 3, gridBranchId: 1, date: d('2026-10-31') }];
    const { service, calls } = make({ old });
    const e = await service.save('t10.xlsx', FILE, answers({ people: { 8: null }, branches: { ...ALL.branches, '22 MẪU': 1 } }), { userId: 5 }).catch((x) => x);
    expect(e.getStatus()).toBe(409);
    const { reason, exists, changes, questions } = e.getResponse();
    expect(exists).toBe(true);
    expect(questions).toContainEqual({ staffId: 1, name: 'NV901 – Người 1', date: '2026-10-05', why: null, machine: null, old: '1', oldAt: 'CN01', oldChoice: null, sheet: 'OFF', branchId: 1 });
    expect([reason, changes.map((c: any) => [c.staffId, c.name, c.kind, c.days.length])]).toEqual(['month_differs', [[1, 'NV901 – Người 1', 'changed', 30], [3, 'NV903 – Người 3', 'changed', 31], [2, 'NV902 – Người 2', 'added', 31]]]);
    expect(changes[0].days.find((x: any) => x.date === '2026-10-05')).toEqual({ date: '2026-10-05', from: '1', to: 'OFF' });
    expect(calls.marks).toEqual([]);
    await service.save('t10.xlsx', FILE, answers({ replace: true }), { userId: 5 });
    expect(calls.deleted[0]).toEqual({ OR: [{ date: { gte: d('2026-10-01'), lte: d('2026-10-31') }, gridBranchId: { in: [1, 2] }, OR: [{ fileId: { not: null } }, { staffId: { in: [1, 2, 4, 3] } }] }] });
  });

  it('days the punches say differently: a new month waits for a choice too, then saves it and counts by it', async () => {
    // person 1: OFF on the 5th, but punched. The rest of the month is as in the file.
    const punches = [{ staffId: 1, date: '2026-10-05', branchId: 2, in: '07:20', out: '17:40' }];
    const first = make({ punches });
    const e = await first.service.save('t10.xlsx', FILE, answers({ replace: true }), { userId: 5 }).catch((x) => x);
    expect(e.getResponse()).toEqual({
      message: 'Có ngày khác với máy chấm công.', reason: 'month_differs', exists: false, changes: [],
      questions: [{ staffId: 1, name: 'NV901 – Người 1', date: '2026-10-05', why: 'off', machine: { in: '07:20', out: '17:40', branch: 'CN02' }, old: null, oldAt: null, oldChoice: null, sheet: 'OFF', branchId: 1 }],
    });
    expect([first.calls.files, first.calls.marks, first.calls.deleted]).toEqual([[], [], []]);

    const save = async (choice: unknown) => {
      const { service, calls } = make({ punches });
      const res = await service.save('t10.xlsx', FILE, answers({ choices: { '1|2026-10-05': choice } }), { userId: 5 });
      const day = calls.marks.find((m) => m.staffId === 1 && m.date.getTime() === d('2026-10-05').getTime());
      return [day.kind, day.branchId, day.choice, day.fileKind, res.work - 67.5, res.elsewhere - 30, res.off, res.byMachine, res.byHand];
    };
    expect(await save('sheet')).toEqual(['off', 1, 'sheet', null, 0, 0, 1, 0, 0]);
    expect(await save('machine')).toEqual(['off', 1, 'machine', null, 0, 1, 0, 1, 0]);
    expect(await save({ kind: 'half', branchId: 1 })).toEqual(['half', 1, 'fixed', 'off', 0.5, 0, 0, 0, 1]);
    await expect(save({ kind: 'half', branchId: 99 })).rejects.toThrow('Không tìm thấy chi nhánh này.');
  });

  it('a new person can be asked about too: the key is minus the Excel row', async () => {
    const { service, calls } = make({ temp: 'TAM004', sent: [{ branchId: 1, date: '2026-10-12' }] });
    const x = { people: {}, newPeople: { 8: { name: 'Người mới', code: null } } };
    const e = await service.save('t10.xlsx', FILE, answers(x), { userId: 5 }).catch((err) => err);
    const asked = e.getResponse().questions.map((q: any) => [q.staffId, q.date, q.why]);
    expect(asked).toContainEqual([-8, '2026-10-12', 'no_punch']);
    const choices = Object.fromEntries(asked.map(([id, date]: [number, string]) => [`${id}|${date}`, 'machine']));
    const res = await service.save('t10.xlsx', FILE, answers({ ...x, choices }), { userId: 5 });
    expect(res.byMachine).toBe(asked.length);
    expect(calls.marks.filter((m) => m.staffId === 101 && m.choice === 'machine')).toHaveLength(1);
    expect(res.work).toBe(67.5 - asked.length); // no punch, "Theo máy": not a working day
  });

  it('days only typed in the app, of somebody who is not in the file, are not shown as lost', async () => {
    const typed = { staffId: 50, date: d('2026-10-02'), kind: 'half', branchId: 1, gridBranchId: 1, lateAt: null, choice: 'fixed' };
    await make({ old: [{ ...typed, fileId: null }] }).service.save('t10.xlsx', FILE, answers(), { userId: 5 }); // no 409
    const e = await make({ old: [{ ...typed, fileId: 3 }] }).service.save('t10.xlsx', FILE, answers(), { userId: 5 }).catch((x) => x);
    expect(e.getResponse().changes.filter((c: any) => c.kind === 'removed').map((c: any) => c.staffId)).toEqual([50]);
  });

  // Person 3 (own branch 9) helped at branch 3 all month but three days; the grid of branch 9, sent earlier, is still there.
  const own = (date: string, branchId: number) => ({ staffId: 3, date: d(date), kind: 'full', branchId, gridBranchId: 9, lateAt: null });

  it('someone who helped: the days in the grid of the own branch stay, and the same fact in both grids is no question', async () => {
    const { service, calls } = make({ old: [own('2026-10-20', 3), own('2026-10-21', 3)] });
    await service.save('t10.xlsx', FILE, answers(), { userId: 5 }); // no 409
    expect(calls.deleted[0].OR).toHaveLength(1); // only this file's branches
    expect(calls.marks.filter((m) => m.staffId === 3)).toHaveLength(29);
  });

  it('the two grids say different things about a day: asked first, then only that day is replaced', async () => {
    const { service, calls } = make({ old: [own('2026-10-20', 9), own('2026-10-21', 3)] });
    const e = await service.save('t10.xlsx', FILE, answers(), { userId: 5 }).catch((x) => x);
    expect(e.getResponse().changes.find((c: any) => c.staffId === 3).days).toContainEqual({ date: '2026-10-20', from: 'CN09', to: 'CN03' });
    await service.save('t10.xlsx', FILE, answers({ replace: true }), { userId: 5 });
    expect(calls.deleted[0].OR.slice(1)).toEqual([{ staffId: 3, date: d('2026-10-20') }]);
  });

  it('new people are saved with the grid: branch and first day from the file, a temporary code when there is none', async () => {
    const { service, calls } = make({ temp: 'TAM004' });
    const res = await service.save('t10.xlsx', FILE, answers({ people: {}, newPeople: { 8: { name: ' Người mới ', code: null } } }), { userId: 5 });
    expect(res).toMatchObject({ people: 4, added: 1 });
    expect(calls.added).toEqual([{ code: 'TAM005', name: 'Người mới', branchId: 1, startDate: d('2026-10-12'), endDate: d('2026-10-17') }]);
    expect(calls.marks.filter((m) => m.staffId === 101)).toHaveLength(6);
    expect(calls.marks.every((m) => m.staffId > 0)).toBe(true);
    expect(calls.retried).toEqual(['TAM005']);
    expect(calls.rebuild).toEqual([['2026-10-01', '2026-10-31'], ['2026-10-01']]);
  });

  it('a new code somebody has already is refused', async () => {
    const { service, calls } = make();
    await expect(service.save('t10.xlsx', FILE, answers({ people: {}, newPeople: { 8: { name: 'A', code: 'nv901' } } }), { userId: 5 })).rejects.toThrow('mã nv901 đã có người dùng');
    expect(calls.marks).toEqual([]);
  });

  it('someone with a temporary code gets the real one of the file; a real code never changes', async () => {
    const a = make({ four: 'TAM001' });
    const noCode = await a.service.save('t10.xlsx', FILE, answers(), { userId: 5 }); // row 8 has no code: nothing to change to
    expect([noCode.added, a.calls.staff]).toEqual([0, []]);
    // row 6 has the code NV901; here nobody has it yet
    const b = make({ four: 'TAM001', one: 'X1' });
    const res = await b.service.save('t10.xlsx', FILE, answers({ people: { 6: 4, 8: null } }), { userId: 5 }).catch((e) => e);
    expect(res.message).toContain('NV901 đã có người dùng'); // taken meanwhile
    const c = make({ four: 'TAM001', one: 'X1', used: [] });
    expect(await c.service.save('t10.xlsx', FILE, answers({ people: { 6: 4, 8: null } }), { userId: 5 })).toMatchObject({ added: 0 });
    expect(c.calls.staff).toEqual([{ where: { id: 4 }, data: { code: 'NV901' } }]);
    expect(c.calls.retried).toEqual(['NV901']);
    expect(c.calls.added).toEqual([]);
  });

  it('helping out never changes the own branch; a yes does, from that day', async () => {
    const plain = make();
    await plain.service.save('t10.xlsx', FILE, answers(), { userId: 5 });
    expect([plain.calls.moves, plain.calls.staff]).toEqual([[], []]);
    const { service, calls } = make();
    expect(await service.save('t10.xlsx', FILE, answers({ moves: [9, 7] }), { userId: 5 })).toMatchObject({ moved: 1 }); // row 7 helped two days: not a move
    expect(calls.moves).toEqual([{ staffId: 3, fromBranchId: 9, date: d('2026-10-04') }]);
    expect(calls.staff).toEqual([{ where: { id: 3 }, data: { branchId: 3 } }]);
  });

  it('days that have not come yet are not saved', async () => {
    vi.setSystemTime(new Date('2026-10-04T05:00:00Z'));
    const { service, calls } = make();
    await service.save('t10.xlsx', FILE, answers(), { userId: 5 });
    expect(Math.max(...calls.marks.map((m) => m.date.getTime()))).toBe(d('2026-10-04').getTime());
  });

  it('a file without a grid is refused', async () => {
    await expect(make().service.save('x.xlsx', PUNCHES, answers(), { userId: 5 })).rejects.toThrow('không phải bảng công tháng');
  });
});

it('workDays: only what the staff list does not say yet', () => {
  const cells = [{ day: 12, kind: 'full' as const }, { day: 13, kind: 'left' as const }];
  const none = { startDate: null, endDate: null, moves: [] };
  expect(workDays(cells, '2026-10', none)).toEqual({ startDate: '2026-10-12', endDate: '2026-10-12' });
  expect(workDays(cells, '2026-10', { ...none, startDate: d('2026-10-12'), endDate: d('2026-10-12') })).toEqual({ startDate: null, endDate: null });
  expect(workDays(cells, '2026-10', { ...none, moves: [{ date: d('2026-11-01'), fromBranchId: 1 }] }).endDate).toBeNull();
  expect(workDays([{ day: 1, kind: 'full' }], '2026-10', none)).toEqual({ startDate: null, endDate: null });
});

it('longStay: only until the end of the row and for two weeks or more', () => {
  const at = (from: number, to: number, text = 'X') => Array.from({ length: to - from + 1 }, (_, i) => ({ day: from + i, kind: 'text' as const, text }));
  const full = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ day: from + i, kind: 'full' as const }));
  const b = (t: string) => (t === 'X' ? 10 : 11);
  expect(longStay([...full(1, 24), ...at(25, 31)], b)).toBeNull(); // a week at the end of the month: helping out
  expect(longStay([...full(1, 5), ...at(6, 25), ...full(26, 31)], b)).toBeNull(); // came back
  expect(longStay([...full(1, 13), ...at(14, 20), { day: 21, kind: 'off' }, ...at(22, 31)], b)).toEqual({ day: 14, branchId: 10 });
  expect(longStay([...at(1, 16, 'Y'), ...at(17, 31)], b)).toEqual({ day: 17, branchId: 10 });
  expect(longStay([...at(1, 20), { day: 21, kind: 'left' }], b)).toBeNull();
});

it('parseAnswers refuses what it does not know', () => {
  for (const x of ['[]', '{', '{"month":"2026-13"}', '{"people":{"8":"x"}}', '{"starts":[0]}', '{"newPeople":{"8":{"name":""}}}', '{"newPeople":{"8":{"name":"A","code":"N 1"}}}', '{"moves":["a"]}', '{"choices":[]}', '{"choices":{"x":"sheet"}}', '{"choices":{"1|2026-10-05":"no"}}', '{"choices":{"1|2026-10-05":{"kind":"left","branchId":1}}}', '{"choices":{"1|2026-10-05":{"kind":"off"}}}', '{"branches":{"a":-1}}']) expect(() => parseAnswers(x)).toThrow();
  expect(parseAnswers(undefined)).toMatchObject({ replace: false });
});
