// Fake Prisma: no database.
import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { clipRange, type SummaryService } from '../summary/summary.service.js';
import { parseRuleInput, RulesService } from './rules.service.js';

const ok = { branchId: null, lateAfter: '07:20', graceMin: 5, earlyBefore: '17:30', validFrom: '2026-12-07' };

describe('parseRuleInput', () => {
  it('accepts a good body; graceMin defaults to 0', () => {
    expect(parseRuleInput(ok)).toEqual(ok);
    expect(parseRuleInput({ ...ok, graceMin: undefined, branchId: 2 })).toMatchObject({ graceMin: 0, branchId: 2 });
  });
  it.each([
    ['not an object', null],
    ['bad time', { ...ok, lateAfter: '7:30' }],
    ['24:00', { ...ok, earlyBefore: '24:00' }],
    ['early before late', { ...ok, lateAfter: '17:30', earlyBefore: '07:30' }],
    ['negative grace', { ...ok, graceMin: -1 }],
    ['grace not whole', { ...ok, graceMin: 1.5 }],
    ['grace too big', { ...ok, graceMin: 121 }],
    ['bad date', { ...ok, validFrom: '2026-02-30' }],
    ['bad branch', { ...ok, branchId: 'CN01' }],
  ])('rejects %s', (_n, body) => {
    expect(() => parseRuleInput(body)).toThrow(BadRequestException);
  });
});

function fake(open: { id: number; validFrom: string } | null, branchExists = true) {
  const writes: { op: string; id?: number; data: Record<string, unknown> }[] = [];
  const rebuilds: string[] = [];
  const tx = {
    $executeRaw: async () => 0,
    rule: {
      findFirst: async () => (open ? { id: open.id, validFrom: new Date(`${open.validFrom}T00:00:00Z`) } : null),
      update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
        writes.push({ op: 'update', id: where.id, data });
        return { id: where.id };
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        writes.push({ op: 'create', data });
        return { id: 99 };
      },
    },
  };
  const prisma = {
    branch: { findUnique: async () => (branchExists ? { id: 2 } : null) },
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  };
  const summary = { rebuildData: async (from: string) => (rebuilds.push(from), { from, to: '2026-12-21', staffDays: 1, branchDays: 1 }) };
  return { service: new RulesService(prisma as unknown as PrismaService, summary as unknown as SummaryService), writes, rebuilds };
}

describe('RulesService.create', () => {
  it('closes the open rule the day before, adds the new one, rebuilds from validFrom', async () => {
    const { service, writes, rebuilds } = fake({ id: 1, validFrom: '2026-01-01' });
    const res = await service.create(ok);
    expect(writes).toEqual([
      { op: 'update', id: 1, data: { validTo: new Date('2026-12-06T00:00:00Z') } },
      { op: 'create', data: { lateAfter: '07:20', graceMin: 5, earlyBefore: '17:30', branchId: null, validFrom: new Date('2026-12-07T00:00:00Z') } },
    ]);
    expect(rebuilds).toEqual(['2026-12-07']);
    expect(res.ruleId).toBe(99);
  });

  it('same start day → changes that rule in place', async () => {
    const { service, writes } = fake({ id: 5, validFrom: '2026-12-07' });
    await service.create(ok);
    expect(writes).toEqual([{ op: 'update', id: 5, data: { lateAfter: '07:20', graceMin: 5, earlyBefore: '17:30' } }]);
  });

  it('start before the current rule → 400, nothing written', async () => {
    const { service, writes, rebuilds } = fake({ id: 5, validFrom: '2026-12-10' });
    await expect(service.create(ok)).rejects.toBeInstanceOf(BadRequestException);
    expect(writes).toEqual([]);
    expect(rebuilds).toEqual([]);
  });

  it('first rule for a branch → just create', async () => {
    const { service, writes } = fake(null);
    await service.create({ ...ok, branchId: 2 });
    expect(writes.map((w) => w.op)).toEqual(['create']);
  });

  it('unknown branch → 400', async () => {
    const { service } = fake(null, false);
    await expect(service.create({ ...ok, branchId: 2 })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('clipRange', () => {
  const data = { from: '2026-12-07', to: '2026-12-21' };
  it('keeps only dates with data', () => {
    expect(clipRange('0001-01-01', '9999-12-31', data)).toEqual(data);
    expect(clipRange('2026-12-10', '9999-12-31', data)).toEqual({ from: '2026-12-10', to: '2026-12-21' });
  });
  it('nothing to do when no data or no overlap', () => {
    expect(clipRange('2026-12-01', '2026-12-31', null)).toBeNull();
    expect(clipRange('2027-01-01', '9999-12-31', data)).toBeNull();
  });
  it('caps at 366 days, keeping the newest', () => {
    expect(clipRange('0001-01-01', '9999-12-31', { from: '2020-01-01', to: '2026-12-21' })).toEqual({ from: '2025-12-21', to: '2026-12-21' });
  });
});
