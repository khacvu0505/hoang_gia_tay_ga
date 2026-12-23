// Fake Prisma: no database.
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SummaryService } from '../summary/summary.service.js';
import { ErrorsService, parseFixBody, parseIgnoreBody, parseStatus, parseWordBody } from './errors.service.js';

const fixed = { staff_code: 'NV001', branch_code: 'CN01', punch_time: '2026-12-07 07:10:00', type: 'in' };

const aliases = [{ kind: 'staff', code: '0001', staffId: 1, branchId: null }, { kind: 'branch', code: 'Q1', staffId: null, branchId: 1 }];

function fake(opts: { status?: 'open' | 'fixed' | 'ignored' | null; punchExists?: boolean; fileBranch?: number } = {}) {
  const status = opts.status === undefined ? 'open' : opts.status;
  const calls = { punches: [] as unknown[], updates: [] as unknown[], rebuild: [] as string[][] };
  const updateMany = async ({ where, data }: { where: { status: { in: string[] } }; data: unknown }) => {
    const hit = status !== null && where.status.in.includes(status);
    if (hit) calls.updates.push(data);
    return { count: hit ? 1 : 0 };
  };
  const tx = {
    punch: {
      createManyAndReturn: async ({ data }: { data: unknown[] }) => {
        calls.punches.push(...data);
        return opts.punchExists ? [] : [{ id: 1 }];
      },
    },
    ingestError: { updateMany },
  };
  const prisma = {
    ingestError: {
      findUnique: async () => (status === null ? null : { fileId: 3, status, file: { branchId: opts.fileBranch ?? null } }),
      updateMany,
    },
    staff: { findMany: async () => [{ id: 1, code: 'NV001', branchId: 1 }, { id: 2, code: 'NV002', branchId: 2 }] },
    branch: { findMany: async () => [{ id: 1, code: 'CN01' }, { id: 2, code: 'CN02' }] },
    codeAlias: { findMany: async () => aliases },
    typeWord: { findMany: async () => [] },
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  };
  const summary = {
    rebuild: async (from: string, to: string) => (calls.rebuild.push([from, to]), { from, to, staffDays: 30, branchDays: 4 }),
  };
  return { service: new ErrorsService(prisma as unknown as PrismaService, summary as unknown as SummaryService), calls };
}

describe('ErrorsService.fix', () => {
  it('adds the punch with the original file id, marks fixed, rebuilds that day', async () => {
    const { service, calls } = fake();
    const res = await service.fix(9, fixed);
    expect(calls.punches).toEqual([
      { staffId: 1, branchId: 1, punchAt: new Date('2026-12-07T00:10:00Z'), type: 'in', fileId: 3 },
    ]);
    expect(calls.updates).toEqual([{ status: 'fixed' }]);
    expect(calls.rebuild).toEqual([['2026-12-07', '2026-12-07']]);
    expect(res.status).toBe('fixed');
  });

  it('an ignored row can still be fixed', async () => {
    const { service } = fake({ status: 'ignored' });
    await expect(service.fix(9, fixed)).resolves.toMatchObject({ status: 'fixed' });
  });

  it('corrected row still bad → 400 with the reason, nothing written', async () => {
    const { service, calls } = fake();
    await expect(service.fix(9, { ...fixed, staff_code: 'NV999' })).rejects.toMatchObject({
      response: { reason: 'unknown_staff' },
    });
    expect(calls.punches).toEqual([]);
  });

  it('punch already exists → nothing to add: set aside, no rebuild', async () => {
    const { service, calls } = fake({ punchExists: true });
    expect(await service.fix(9, fixed)).toEqual({ id: 9, status: 'ignored', summary: null });
    expect(calls.updates).toEqual([{ status: 'ignored' }]);
    expect(calls.rebuild).toEqual([]);
  });

  it('already fixed → 400; unknown id → 404', async () => {
    await expect(fake({ status: 'fixed' }).service.fix(9, fixed)).rejects.toBeInstanceOf(BadRequestException);
    await expect(fake({ status: null }).service.fix(9, fixed)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ErrorsService.fix by a trưởng cửa hàng (store 1)', () => {
  it('own file, own person, own store → saved', async () => {
    await expect(fake({ fileBranch: 1 }).service.fix(9, fixed, 1)).resolves.toMatchObject({ status: 'fixed' });
  });
  it('a row of another store, or of the whole company, does not exist for them', async () => {
    for (const fileBranch of [2, undefined]) await expect(fake({ fileBranch }).service.fix(9, fixed, 1)).rejects.toBeInstanceOf(NotFoundException);
  });
  it('cannot add a punch at another store or for its people', async () => {
    for (const change of [{ branch_code: 'CN02' }, { staff_code: 'NV002' }]) {
      const { service, calls } = fake({ fileBranch: 1 });
      await expect(service.fix(9, { ...fixed, ...change }, 1)).rejects.toBeInstanceOf(ForbiddenException);
      expect(calls.punches).toEqual([]);
    }
  });
});

describe('ErrorsService.setStatus', () => {
  it('ignores an open row', async () => {
    const { service, calls } = fake();
    await expect(service.setStatus(9, 'ignored')).resolves.toEqual({ id: 9, status: 'ignored' });
    expect(calls.updates).toEqual([{ status: 'ignored' }]);
  });
  it('a fixed row cannot change; unknown id → 404', async () => {
    await expect(fake({ status: 'fixed' }).service.setStatus(9, 'open')).rejects.toBeInstanceOf(BadRequestException);
    await expect(fake({ status: null }).service.setStatus(9, 'open')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('questions', () => {
  const row = (id: number, reason: string, payload: Record<string, string>) => ({ id, fileId: 3, file: { branchId: null as number | null }, reason, payload: { staff_code: 'NV001', branch_code: 'CN01', type: 'in', ...payload } });
  const OPEN = [
    row(1, 'unknown_staff', { staff_code: '0001', punch_time: '2026-12-08 07:00:00' }), // fine once 0001 is known
    row(2, 'unknown_staff', { staff_code: ' 0001 ', branch_code: 'CN01', punch_time: '2026-12-10 07:00:00' }), // punch already there
    row(3, 'unknown_staff', { staff_code: '0001', punch_time: '25:61' }), // next problem: the time
    row(4, 'unknown_staff', { staff_code: 'NV999', branch_code: 'CN02', punch_time: '2026-12-09 07:00:00' }), // another code
    row(5, 'unknown_branch', { branch_code: 'Q9', punch_time: '2026-12-09 07:00:00' }),
    row(6, 'bad_type', { type: 'IN1', punch_time: '2026-12-11 07:00:00' }),
    row(7, 'bad_type', { type: ' in1 ', punch_time: '2026-12-12 07:00:00' }),
    row(8, 'bad_type', { type: '3', punch_time: '2026-12-13 07:00:00' }),
  ];
  function retryFake() {
    const updates: { ids: number[]; data: unknown }[] = [];
    const punches: unknown[] = [];
    const rebuilds: string[][] = [];
    const words: { word: string; type: string }[] = [];
    const updateMany = async ({ where, data }: { where: { id: { in: number[] } }; data: unknown }) => (updates.push({ ids: where.id.in, data }), { count: where.id.in.length });
    const prisma = {
      ingestError: { updateMany, count: async () => 0, findMany: async ({ where }: { where: { reason: string | { in: string[] } } }) => OPEN.filter((r) => (typeof where.reason === 'string' ? r.reason === where.reason : where.reason.in.includes(r.reason))) },
      staff: { findMany: async () => [{ id: 1, code: 'NV001', branchId: 1 }] },
      branch: { findMany: async () => [{ id: 1, code: 'CN01' }] },
      codeAlias: { findMany: async () => aliases },
      typeWord: {
        findMany: async () => words,
        findUnique: async ({ where }: { where: { word: string } }) => (where.word === 'ca1' ? { type: 'in' } : null),
        upsert: async ({ create }: { create: { word: string; type: string } }) => void words.push(create),
      },
      $transaction: async (fn: (t: unknown) => Promise<unknown>) =>
        fn({
          punch: { createManyAndReturn: async ({ data }: { data: { punchAt: Date }[] }) => (punches.push(...data), data.filter((p) => p.punchAt.getTime() !== Date.parse('2026-12-10T00:00:00Z'))) },
          ingestError: { updateMany },
        }),
    };
    const summary = { rebuild: async (from: string, to: string) => (rebuilds.push([from, to]), { from, to }) };
    return { service: new ErrorsService(prisma as unknown as PrismaService, summary as unknown as SummaryService), updates, punches, rebuilds };
  }

  it('one line per code and per word, most rows first, with branches and days', async () => {
    const { codes, words, known } = await retryFake().service.questions();
    expect(words).toEqual([{ word: 'IN1', rows: 2 }, { word: '3', rows: 1 }]);
    expect(known).toEqual([]);
    expect(codes).toEqual([
      { kind: 'staff', code: '0001', rows: 3, branchCodes: ['CN01'], firstDay: '2026-12-08', lastDay: '2026-12-10' },
      { kind: 'staff', code: 'NV999', rows: 1, branchCodes: ['CN02'], firstDay: '2026-12-09', lastDay: '2026-12-09' },
      { kind: 'branch', code: 'Q9', rows: 1, branchCodes: ['Q9'], firstDay: '2026-12-09', lastDay: '2026-12-09' },
    ]);
  });

  it('answers: one per code and word, and one for all the rows with their own problem', async () => {
    const one = retryFake().service;
    const singles = (n: number) => vi.spyOn((one as unknown as { prisma: { ingestError: { count: () => Promise<number> } } }).prisma.ingestError, 'count').mockResolvedValue(n);
    singles(83);
    await expect(one.answers()).resolves.toBe(6); // 3 codes + 2 words + 1
    singles(0);
    await expect(one.answers()).resolves.toBe(5);
  });

  it('retry: good rows become punches, known punches are set aside, the others wait with their real reason, other codes are left alone', async () => {
    const { service, updates, punches, rebuilds } = retryFake();
    const res = await service.retry('staff', '0001');
    expect(res).toMatchObject({ fixed: 1, duplicates: 1, stillBad: 1 });
    expect(updates).toEqual([
      { ids: [1], data: { status: 'fixed' } },
      { ids: [2], data: { reason: 'duplicate', status: 'ignored' } },
      { ids: [3], data: { reason: 'bad_time' } },
    ]);
    expect(punches[0]).toEqual({ staffId: 1, branchId: 1, punchAt: new Date('2026-12-08T00:00:00Z'), type: 'in', fileId: 3 });
    expect(rebuilds).toEqual([['2026-12-08', '2026-12-08']]);
  });

  it('addWord: every row with that word goes in, however it was typed', async () => {
    const { service, updates, punches, rebuilds } = retryFake();
    const { retry } = await service.addWord('in1', 'in');
    expect(retry).toMatchObject({ fixed: 2, duplicates: 0, stillBad: 0 });
    expect(updates).toEqual([{ ids: [6, 7], data: { status: 'fixed' } }]);
    expect(punches).toMatchObject([{ type: 'in' }, { type: 'in' }]);
    expect(rebuilds).toEqual([['2026-12-11', '2026-12-12']]);
  });

  it('a store manager cannot change what a word already means', async () => {
    const { service, updates } = retryFake();
    await expect(service.addWord('ca1', 'out', 1)).rejects.toBeInstanceOf(ConflictException);
    expect(updates).toEqual([]);
  });

  it('retry: in a file of store 2, a row that turns out to be store 1 is set aside', async () => {
    const { service, updates, punches } = retryFake();
    OPEN[0].file.branchId = 2;
    try {
      expect(await service.retry('staff', '0001')).toMatchObject({ fixed: 0, duplicates: 1 });
    } finally {
      OPEN[0].file.branchId = null;
    }
    expect(updates).toContainEqual({ ids: [1], data: { reason: 'other_branch', status: 'ignored' } });
    expect(punches).toHaveLength(1);
  });

  it('ignoreMany: the listed rows, or all rows behind one question', async () => {
    const { service, updates } = retryFake();
    expect(await service.ignoreMany({ kind: 'word', value: 'IN1' })).toEqual({ ignored: 2 });
    await service.ignoreMany({ kind: 'staff', value: '0001' });
    await service.ignoreMany({ ids: [3, 5] });
    expect(updates).toEqual([[6, 7], [1, 2, 3], [3, 5]].map((ids) => ({ ids, data: { status: 'ignored' } })));
  });

  it('retry with nothing waiting does nothing', async () => {
    const { service, updates, rebuilds } = retryFake();
    expect(await service.retry('staff', 'NV777')).toEqual({ fixed: 0, duplicates: 0, stillBad: 0, summary: null });
    expect([...updates, ...rebuilds]).toEqual([]);
  });
});

describe('body checks', () => {
  it('parseStatus', () => {
    expect(parseStatus(undefined)).toBeUndefined();
    expect(parseStatus('open')).toBe('open');
    expect(() => parseStatus('done')).toThrow(BadRequestException);
  });
  it('parseWordBody', () => {
    expect(parseWordBody({ word: ' IN1 ', type: 'in' })).toEqual({ word: 'in1', type: 'in' });
    for (const b of [{ word: ' ', type: 'in' }, { word: 'IN1', type: 'Vào' }, { type: 'in' }, null]) expect(() => parseWordBody(b)).toThrow(BadRequestException);
  });
  it('parseIgnoreBody', () => {
    expect(parseIgnoreBody({ ids: [1, 2] })).toEqual({ ids: [1, 2] });
    expect(parseIgnoreBody({ kind: 'word', value: 'IN1' })).toEqual({ kind: 'word', value: 'IN1' });
    for (const b of [{}, { ids: [] }, { ids: ['1'] }, { kind: 'toString', value: 'x' }, { kind: 'staff', value: ' ' }]) expect(() => parseIgnoreBody(b)).toThrow(BadRequestException);
  });
  it('parseFixBody trims, fills blanks, rejects non-text', () => {
    expect(parseFixBody({ staff_code: ' NV001 ', punch_time: '2026-12-07 07:10', type: 'in' })).toEqual({
      staff_code: 'NV001',
      branch_code: '',
      punch_time: '2026-12-07 07:10',
      type: 'in',
    });
    expect(() => parseFixBody({ staff_code: 1 })).toThrow(BadRequestException);
    expect(() => parseFixBody('x')).toThrow(BadRequestException);
  });
});

describe('ErrorsService.list by source', () => {
  it('passes the kind to the query through the file, and returns it', async () => {
    let where: unknown;
    const prisma = {
      ingestError: {
        findMany: async (args: { where: unknown }) => {
          where = args.where;
          return [{ id: 1, fileId: 2, rowNo: 3, reason: 'duplicate', payload: {}, status: 'open', file: { filename: 'a.csv', kind: 'attendance' } }];
        },
      },
    } as unknown as PrismaService;
    const svc = new ErrorsService(prisma, {} as SummaryService);
    const rows = await svc.list('open', 2, 'attendance');
    expect(where).toEqual({ status: 'open', fileId: 2, file: { kind: 'attendance' } });
    expect(rows[0]).toMatchObject({ kind: 'attendance', filename: 'a.csv' });
    await svc.list(undefined, undefined, undefined, false, 3);
    expect(where).toEqual({ file: { branchId: 3 } });
    await svc.list();
    expect(where).toEqual({});
  });
});
