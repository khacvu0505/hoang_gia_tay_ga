// Fake Prisma: no database.
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { ErrorsService } from '../errors/errors.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { localDate, type SummaryService } from '../summary/summary.service.js';
import { BEGINNING, changedFrom, parseAlias, parseBranchCreate, parseStaffCreate, parseStaffUpdate } from './catalog.input.js';
import { CatalogService } from './catalog.service.js';

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe('input checks', () => {
  const ok = { code: ' NV200 ', name: ' Lê Văn A ', branchId: 2, startDate: '2026-12-21' };
  it('trims; empty dates are null', () => {
    expect(parseStaffCreate({ ...ok, endDate: '' })).toEqual({ code: 'NV200', name: 'Lê Văn A', branchId: 2, startDate: '2026-12-21', endDate: null });
    expect(parseStaffUpdate({ name: 'A', branchId: 1 })).toEqual({ name: 'A', branchId: 1, moveDate: null, startDate: null, endDate: null });
    expect(parseAlias({ kind: 'staff', code: '0012', targetId: 3 })).toEqual({ kind: 'staff', code: '0012', targetId: 3 });
  });
  it.each([
    ['no code', { ...ok, code: ' ' }],
    ['space in code', { ...ok, code: 'NV 1' }],
    ['no name', { ...ok, name: '' }],
    ['no branch', { ...ok, branchId: undefined }],
    ['bad date', { ...ok, startDate: '2026-02-30' }],
    ['ends before it starts', { ...ok, endDate: '2026-12-20' }],
  ])('rejects %s', (_n, body) => expect(() => parseStaffCreate(body)).toThrow(BadRequestException));
  it('rejects a bad kind or an empty branch name', () => {
    expect(() => parseAlias({ kind: 'x', code: '1', targetId: 1 })).toThrow(BadRequestException);
    expect(() => parseBranchCreate({ code: 'CN23', name: ' ' })).toThrow(BadRequestException);
  });
});

describe('changedFrom', () => {
  const old = { branchId: 1, startDate: null, endDate: null };
  const next = { name: 'x', branchId: 1, moveDate: null, startDate: null, endDate: null };
  it.each([
    ['only the name', old, next, null],
    ['last day set', old, { ...next, endDate: '2026-12-15' }, '2026-12-15'],
    ['last day moved earlier', { ...old, endDate: '2026-12-15' }, { ...next, endDate: '2026-12-10' }, '2026-12-10'],
    ['last day removed', { ...old, endDate: '2026-12-15' }, next, '2026-12-15'],
    ['first day set', old, { ...next, startDate: '2026-12-10' }, BEGINNING],
    ['moved on a date', old, { ...next, branchId: 2, moveDate: '2026-12-12' }, '2026-12-12'],
    ['branch was wrong', old, { ...next, branchId: 2 }, BEGINNING],
  ])('%s', (_n, a, b, want) => expect(changedFrom(a, b)).toBe(want));
});

type Opts = { moves?: { date: Date; fromBranchId: number }[]; staff?: { branchId: number; startDate: Date | null; endDate: Date | null } | null; lastMove?: { id: number; date: Date; fromBranchId: number } | null; owner?: object; alias?: object; counts?: Record<string, number> };
function fake(o: Opts = {}) {
  const log: unknown[] = [];
  const write = (op: string) => async (args: unknown) => (log.push([op, args]), { id: 50 });
  const tx = {
    $executeRaw: async () => 0,
    staff: {
      findUnique: async () => (o.staff === undefined ? { branchId: 1, startDate: null, endDate: null, moves: o.moves ?? [], _count: o.counts } : o.staff),
      findFirst: async () => o.owner ?? null,
      create: write('staff.create'), update: write('staff.update'), delete: write('staff.delete'),
    },
    branch: {
      findUnique: async ({ where }: { where: { id: number } }) => (where.id < 10 ? { id: where.id, _count: o.counts } : null),
      findFirst: async () => o.owner ?? null,
      create: write('branch.create'), delete: write('branch.delete'),
    },
    dailyBranch: { deleteMany: write('dailyBranch.deleteMany') },
    staffMove: { findFirst: async () => o.lastMove ?? null, findMany: async ({ where: w }: { where: { date: { gt: Date } } }) => (o.moves ?? []).filter((m) => m.date > w.date.gt), create: write('move.create'), delete: write('move.delete'), deleteMany: write('move.deleteMany') },
    codeAlias: { findFirst: async () => o.alias ?? null, create: write('alias.create') },
    payLine: { count: async () => o.counts?.pay ?? 0 },
  };
  const prisma = { $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) };
  const summary = { rebuildData: async (from: string) => (log.push(['rebuild', from]), { from, to: '2026-12-20' }) };
  const errors = { retry: async (kind: string, code: string) => (log.push(['retry', kind, code]), { fixed: 3, duplicates: 0, stillBad: 0, summary: null }) };
  return { service: new CatalogService(prisma as unknown as PrismaService, summary as unknown as SummaryService, errors as unknown as ErrorsService), log };
}
const ops = (log: unknown[]) => log.map((l) => (l as unknown[])[0]);
const edit = (x: object = {}) => parseStaffUpdate({ name: 'A', branchId: 1, ...x });

describe('CatalogService', () => {
  it('new person: saved, waiting rows retried, then rebuilt from the first working day', async () => {
    const { service, log } = fake();
    const res = await service.createStaff(parseStaffCreate({ code: 'NV900', name: 'A', branchId: 2, startDate: '2026-12-08' }));
    expect(log).toEqual([
      ['staff.create', { data: { code: 'NV900', name: 'A', branchId: 2, startDate: d('2026-12-08'), endDate: null }, select: { id: true } }],
      ['retry', 'staff', 'NV900'],
      ['rebuild', '2026-12-08'],
    ]);
    expect(res).toMatchObject({ id: 50, retry: { fixed: 3 } });
  });

  it('a code already used, as own code or as another code → 409, nothing written', async () => {
    const who = { code: 'NV001', name: 'B' };
    for (const o of [{ owner: who }, { alias: { staff: who, branch: null } }]) {
      const { service, log } = fake(o);
      await expect(service.createStaff(parseStaffCreate({ code: 'nv001', name: 'A', branchId: 2 }))).rejects.toBeInstanceOf(ConflictException);
      await expect(service.addAlias({ kind: 'staff', code: 'nv001', targetId: 1 })).rejects.toBeInstanceOf(ConflictException);
      expect(log).toEqual([]);
    }
  });

  it('only a new name: no rebuild', async () => {
    const { service, log } = fake();
    expect(await service.updateStaff(1, edit())).toEqual({ id: 1, rebuilt: null });
    expect(ops(log)).toEqual(['staff.update']);
  });

  it('move on a date: remembers the old branch and rebuilds from that day', async () => {
    const { service, log } = fake();
    await service.updateStaff(1, edit({ branchId: 2, moveDate: '2026-12-12' }));
    expect(log[0]).toEqual(['move.create', { data: { staffId: 1, fromBranchId: 1, date: d('2026-12-12') } }]);
    expect(log.at(-1)).toEqual(['rebuild', '2026-12-12']);
  });

  it('branch was wrong all along: forgets moves, rebuilds everything', async () => {
    const { service, log } = fake();
    await service.updateStaff(1, edit({ branchId: 2 }));
    expect(ops(log)).toEqual(['move.deleteMany', 'staff.update', 'rebuild']);
    expect(log.at(-1)).toEqual(['rebuild', BEGINNING]);
  });

  it('a second move on the same day corrects the first; back to the old branch removes it', async () => {
    const lastMove = { id: 9, date: d('2026-12-12'), fromBranchId: 3 };
    const a = fake({ lastMove });
    await a.service.updateStaff(1, edit({ branchId: 2, moveDate: '2026-12-12' }));
    expect(ops(a.log)).toEqual(['staff.update', 'rebuild']);
    const b = fake({ lastMove });
    await b.service.updateStaff(1, edit({ branchId: 3, moveDate: '2026-12-12' }));
    expect(ops(b.log)).toEqual(['move.delete', 'staff.update', 'rebuild']);
  });

  it('refuses a move before the last one or after the last working day', async () => {
    const { service, log } = fake({ lastMove: { id: 9, date: d('2026-12-12'), fromBranchId: 3 } });
    for (const x of [{ moveDate: '2026-12-11' }, { moveDate: '2026-12-20', endDate: '2026-12-19' }]) await expect(service.updateStaff(1, edit({ branchId: 2, ...x }))).rejects.toBeInstanceOf(BadRequestException);
    expect(log).toEqual([]);
  });

  describe('a move from a day ahead', () => {
    const day = (n: number) => localDate(new Date(Date.now() + n * 86_400_000));
    // At branch 1 now, at 2 from tomorrow: core.staff already says 2.
    const planned = { staff: { branchId: 2, startDate: null, endDate: null, moves: [{ date: d(day(1)), fromBranchId: 1 }] }, moves: [{ date: d(day(1)), fromBranchId: 1 }] };
    it('is saved like any other move', async () => {
      const { service, log } = fake();
      await service.updateStaff(1, edit({ branchId: 2, moveDate: day(1) }));
      expect(log[0]).toEqual(['move.create', { data: { staffId: 1, fromBranchId: 1, date: d(day(1)) } }]);
    });
    it('a new name leaves the plan alone', async () => {
      const { service, log } = fake(planned);
      expect(await service.updateStaff(1, edit({ name: 'B' }))).toEqual({ id: 1, rebuilt: null });
      expect(log).toEqual([['staff.update', { where: { id: 1 }, data: { name: 'B', startDate: null, endDate: null } }]]);
    });
    it('no other change of branch, and no last day before it: cancel first', async () => {
      const { service, log } = fake(planned);
      for (const x of [{ branchId: 2 }, { branchId: 3, moveDate: day(0) }, { endDate: day(0) }]) await expect(service.updateStaff(1, edit(x))).rejects.toThrow('Huỷ lịch đó trước');
      expect(log).toEqual([]);
    });
    it('cancel: back to the branch of now; not once the day has come', async () => {
      const { service, log } = fake(planned);
      await service.cancelMove(1);
      expect(ops(log)).toEqual(['move.deleteMany', 'staff.update', 'rebuild']);
      expect(log[1]).toEqual(['staff.update', { where: { id: 1 }, data: { branchId: 1 } }]);
      const begun = fake({ moves: [{ date: d(day(0)), fromBranchId: 1 }] });
      await expect(begun.service.cancelMove(1)).rejects.toBeInstanceOf(ConflictException);
      expect(begun.log).toEqual([]);
    });
  });

  it('delete: only when nothing refers to it', async () => {
    const free = fake({ counts: { punches: 0 } });
    await free.service.removeStaff(1);
    expect(ops(free.log)).toEqual(['staff.delete', 'rebuild']);
    const used = fake({ counts: { punches: 0, rules: 1 } });
    await expect(used.service.removeBranch(1)).rejects.toBeInstanceOf(ConflictException);
    await expect(fake({ counts: { punches: 4 } }).service.removeStaff(1)).rejects.toBeInstanceOf(ConflictException);
    await expect(fake({ counts: { punches: 0, pay: 1 } }).service.removeStaff(1)).rejects.toThrow('đã có lương');
    await expect(fake({ staff: null }).service.removeStaff(1)).rejects.toBeInstanceOf(NotFoundException);
    expect(used.log).toEqual([]);
  });

  it('another code: saved, then its waiting rows are retried', async () => {
    const { service, log } = fake();
    expect(await service.addAlias({ kind: 'staff', code: '0012', targetId: 4 })).toMatchObject({ id: 50, retry: { fixed: 3 } });
    expect(log).toEqual([['alias.create', { data: { kind: 'staff', code: '0012', staffId: 4 }, select: { id: true } }], ['retry', 'staff', '0012']]);
  });
});

it('a temporary code can be changed, any other cannot', async () => {
  const a = fake({ staff: { code: 'TAM001', branchId: 1, startDate: null, endDate: null, moves: [] } as never });
  await a.service.updateStaff(1, edit({ code: 'NV7' }));
  expect(a.log).toEqual([['staff.update', { where: { id: 1 }, data: { name: 'A', code: 'NV7', startDate: null, endDate: null } }], ['retry', 'staff', 'NV7']]);
  const b = fake({ staff: { code: 'NV1', branchId: 1, startDate: null, endDate: null, moves: [] } as never });
  await expect(b.service.updateStaff(1, edit({ code: 'NV7' }))).rejects.toThrow('mã tạm');
  expect(b.log).toEqual([]);
});

it('a code only comes along when it was sent', () => {
  expect(parseStaffUpdate({ name: 'A', branchId: 1, code: ' NV7 ' }).code).toBe('NV7');
  expect(() => parseStaffUpdate({ name: 'A', branchId: 1, code: 'N 7' })).toThrow();
});
