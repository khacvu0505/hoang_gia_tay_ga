// Fake Prisma: no database.
import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SummaryService } from '../summary/summary.service.js';
import { ErrorsService, parseFixBody, parseStatus } from './errors.service.js';

const fixed = { staff_code: 'NV001', branch_code: 'CN01', punch_time: '2026-12-07 07:10:00', type: 'in' };

function fake(opts: { status?: 'open' | 'fixed' | 'ignored' | null; punchExists?: boolean } = {}) {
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
      findUnique: async () => (status === null ? null : { fileId: 3, status }),
      updateMany,
    },
    staff: { findMany: async () => [{ id: 1, code: 'NV001', branchId: 1 }] },
    branch: { findMany: async () => [{ id: 1, code: 'CN01' }] },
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

  it('punch already exists → 400 duplicate, error stays open', async () => {
    const { service, calls } = fake({ punchExists: true });
    await expect(service.fix(9, fixed)).rejects.toMatchObject({ response: { reason: 'duplicate' } });
    expect(calls.updates).toEqual([]);
    expect(calls.rebuild).toEqual([]);
  });

  it('already fixed → 400; unknown id → 404', async () => {
    await expect(fake({ status: 'fixed' }).service.fix(9, fixed)).rejects.toBeInstanceOf(BadRequestException);
    await expect(fake({ status: null }).service.fix(9, fixed)).rejects.toBeInstanceOf(NotFoundException);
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

describe('body checks', () => {
  it('parseStatus', () => {
    expect(parseStatus(undefined)).toBeUndefined();
    expect(parseStatus('open')).toBe('open');
    expect(() => parseStatus('done')).toThrow(BadRequestException);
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
    await svc.list();
    expect(where).toEqual({});
  });
});
