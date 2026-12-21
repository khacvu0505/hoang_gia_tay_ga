// Fake Prisma: no database.
import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SummaryService } from '../summary/summary.service.js';
import { ClosuresService, parseClosureCreate, parseClosureUpdate } from './closures.service.js';

const ok = { branchIds: [3, 5], dateFrom: '2027-02-15', dateTo: '2027-02-16', reason: '  Đi du lịch ' };

describe('parseClosureCreate', () => {
  it('accepts a good body; trims the reason; drops repeated ids; null = every branch', () => {
    expect(parseClosureCreate({ ...ok, branchIds: [3, 5, 3] })).toEqual({ ...ok, branchIds: [3, 5], reason: 'Đi du lịch' });
    expect(parseClosureCreate({ ...ok, branchIds: null })).toMatchObject({ branchIds: null });
    expect(parseClosureCreate({ ...ok, branchIds: undefined, dateTo: '2027-02-15' })).toMatchObject({ branchIds: null });
  });
  it.each([
    ['not an object', null],
    ['a list', []],
    ['empty branch list', { ...ok, branchIds: [] }],
    ['bad branch id', { ...ok, branchIds: ['CN01'] }],
    ['bad date', { ...ok, dateFrom: '2027-02-30' }],
    ['other date format', { ...ok, dateTo: '16/02/2027' }],
    ['from after to', { ...ok, dateFrom: '2027-02-17' }],
    ['too long', { ...ok, dateFrom: '2026-01-01', dateTo: '2027-12-31' }],
    ['no reason', { ...ok, reason: '   ' }],
    ['reason too long', { ...ok, reason: 'x'.repeat(101) }],
  ])('rejects %s', (_n, body) => {
    expect(() => parseClosureCreate(body)).toThrow(BadRequestException);
  });
});

describe('parseClosureUpdate', () => {
  it('takes one branch or null', () => {
    expect(parseClosureUpdate({ branchId: 4, dateFrom: '2027-02-15', dateTo: '2027-02-15', reason: 'Tết' })).toEqual({
      branchId: 4, dateFrom: '2027-02-15', dateTo: '2027-02-15', reason: 'Tết',
    });
    expect(parseClosureUpdate({ dateFrom: '2027-02-15', dateTo: '2027-02-15', reason: 'Tết' })).toMatchObject({ branchId: null });
    expect(() => parseClosureUpdate({ branchId: 0, dateFrom: '2027-02-15', dateTo: '2027-02-15', reason: 'Tết' })).toThrow(BadRequestException);
  });
});

type Row = { id: number; branchId: number | null; dateFrom: Date; dateTo: Date; reason: string };

function fake(existing: Row | null = null, branches = [3, 5]) {
  const writes: { op: string; id?: number; data?: Record<string, unknown> }[] = [];
  const rebuilds: [string, string][] = [];
  let next = 10;
  const tx = {
    $executeRaw: async () => 0,
    branchClosure: {
      create: async ({ data }: { data: Record<string, unknown> }) => (writes.push({ op: 'create', data }), { id: next++ }),
      findUnique: async () => existing,
      update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => (writes.push({ op: 'update', id: where.id, data }), {}),
      delete: async ({ where }: { where: { id: number } }) => (writes.push({ op: 'delete', id: where.id }), {}),
    },
  };
  const prisma = {
    branch: { findMany: async ({ where }: { where: { id: { in: number[] } } }) => where.id.in.filter((id) => branches.includes(id)).map((id) => ({ id })) },
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  };
  const summary = { rebuildData: async (from: string, to: string) => (rebuilds.push([from, to]), { from, to, staffDays: 1, branchDays: 1 }) };
  return { service: new ClosuresService(prisma as unknown as PrismaService, summary as unknown as SummaryService), writes, rebuilds };
}

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe('ClosuresService', () => {
  it('create: one row per branch, then rebuilds the closed days', async () => {
    const { service, writes, rebuilds } = fake();
    const res = await service.create(parseClosureCreate(ok));
    expect(writes).toEqual([
      { op: 'create', data: { dateFrom: d('2027-02-15'), dateTo: d('2027-02-16'), reason: 'Đi du lịch', branchId: 3 } },
      { op: 'create', data: { dateFrom: d('2027-02-15'), dateTo: d('2027-02-16'), reason: 'Đi du lịch', branchId: 5 } },
    ]);
    expect(res.ids).toEqual([10, 11]);
    expect(rebuilds).toEqual([['2027-02-15', '2027-02-16']]);
  });

  it('create for every branch: one row with branchId null', async () => {
    const { service, writes } = fake();
    await service.create(parseClosureCreate({ ...ok, branchIds: null }));
    expect(writes).toEqual([{ op: 'create', data: expect.objectContaining({ branchId: null }) }]);
  });

  it('create with an unknown branch → 400, nothing written', async () => {
    const { service, writes, rebuilds } = fake(null, [3]);
    await expect(service.create(parseClosureCreate(ok))).rejects.toBeInstanceOf(BadRequestException);
    expect(writes).toEqual([]);
    expect(rebuilds).toEqual([]);
  });

  it('update: saves, then rebuilds the old days and the new days', async () => {
    const { service, writes, rebuilds } = fake({ id: 7, branchId: 3, dateFrom: d('2026-12-10'), dateTo: d('2026-12-10'), reason: 'x' });
    await service.update(7, parseClosureUpdate({ branchId: 5, dateFrom: '2026-12-12', dateTo: '2026-12-13', reason: 'Sửa cửa hàng' }));
    expect(writes).toEqual([
      { op: 'update', id: 7, data: { branchId: 5, dateFrom: d('2026-12-12'), dateTo: d('2026-12-13'), reason: 'Sửa cửa hàng' } },
    ]);
    expect(rebuilds).toEqual([['2026-12-10', '2026-12-10'], ['2026-12-12', '2026-12-13']]);
  });

  it('remove: deletes, then rebuilds its days', async () => {
    const { service, writes, rebuilds } = fake({ id: 7, branchId: null, dateFrom: d('2026-12-10'), dateTo: d('2026-12-11'), reason: 'Tết' });
    await service.remove(7);
    expect(writes).toEqual([{ op: 'delete', id: 7 }]);
    expect(rebuilds).toEqual([['2026-12-10', '2026-12-11']]);
  });

  it('update / remove an unknown id → 404, nothing rebuilt', async () => {
    const { service, rebuilds } = fake(null);
    await expect(service.remove(1)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.update(1, parseClosureUpdate({ dateFrom: '2026-12-10', dateTo: '2026-12-10', reason: 'Tết' }))).rejects.toBeInstanceOf(NotFoundException);
    expect(rebuilds).toEqual([]);
  });
});
