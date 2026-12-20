// Uses a fake Prisma: these tests never touch a database.
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { parseMapping } from './ingest.controller.js';
import type { SummaryService } from '../summary/summary.service.js';
import { IngestService } from './ingest.service.js';

const CSV = Buffer.from(
  [
    'staff_code,branch_code,punch_time,type',
    'NV001,CN01,2026-12-07 07:10:00,in', // already in the DB → duplicate
    'NV001,CN01,2026-12-07 17:40:00,out',
    'NV999,CN01,2026-12-07 07:00:00,in', // unknown staff
  ].join('\n'),
);

function fakePrisma(opts: { existingFileId?: number; punchInDb?: Date; rebuildFails?: boolean } = {}) {
  const calls = { transaction: 0, punches: [] as unknown[], errors: [] as unknown[], raw: [] as unknown[], rebuild: [] as string[][] };
  const tx = {
    uploadFile: { create: async () => ({ id: 7 }) },
    attendanceRow: { createMany: async ({ data }: { data: unknown[] }) => void calls.raw.push(...data) },
    punch: {
      createManyAndReturn: async ({ data }: { data: { staffId: number; punchAt: Date }[] }) => {
        calls.punches.push(...data);
        return data.filter((p) => p.punchAt.getTime() !== opts.punchInDb?.getTime());
      },
    },
    ingestError: { createMany: async ({ data }: { data: unknown[] }) => void calls.errors.push(...data) },
  };
  const prisma = {
    uploadFile: { findUnique: async () => (opts.existingFileId ? { id: opts.existingFileId } : null) },
    staff: { findMany: async () => [{ id: 1, code: 'NV001', branchId: 1 }] },
    branch: { findMany: async () => [{ id: 1, code: 'CN01' }] },
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
      calls.transaction++;
      return fn(tx);
    },
  };
  const summary = {
    rebuild: async (from: string, to: string) => {
      calls.rebuild.push([from, to]);
      if (opts.rebuildFails) throw new Error('db down');
      return { from, to, staffDays: 1, branchDays: 1 };
    },
  };
  return { service: new IngestService(prisma as unknown as PrismaService, summary as unknown as SummaryService), calls };
}

describe('IngestService.upload', () => {
  it('same file again is refused and writes nothing', async () => {
    const { service, calls } = fakePrisma({ existingFileId: 3 });
    await expect(service.upload('a.csv', CSV)).rejects.toBeInstanceOf(ConflictException);
    expect(calls.transaction).toBe(0);
  });

  it('keeps every raw row, inserts good punches, queues the rest', async () => {
    const { service, calls } = fakePrisma({ punchInDb: new Date('2026-12-07T00:10:00Z') });
    const res = await service.upload('a.csv', CSV);
    expect(res).toEqual({
      fileId: 7,
      rows: 3,
      inserted: 1,
      errors: 2,
      byReason: { duplicate: 1, unknown_staff: 1 },
      summary: { from: '2026-12-07', to: '2026-12-07', staffDays: 1, branchDays: 1 },
    });
    expect(calls.rebuild).toEqual([['2026-12-07', '2026-12-07']]);
    expect(calls.raw).toHaveLength(3);
    expect(calls.errors).toMatchObject([
      { fileId: 7, rowNo: 1, reason: 'duplicate' },
      { fileId: 7, rowNo: 3, reason: 'unknown_staff' },
    ]);
  });

  it('a failed rebuild keeps the upload and says so', async () => {
    const { service } = fakePrisma({ rebuildFails: true });
    const res = await service.upload('a.csv', CSV);
    expect(res.inserted).toBe(2);
    expect(res.summary).toEqual({ error: 'db down' });
  });

  it('no new punches → no rebuild', async () => {
    const { service, calls } = fakePrisma();
    const res = await service.upload('a.csv', Buffer.from('staff_code,branch_code,punch_time,type\nNV999,CN01,2026-12-07 07:00:00,in\n'));
    expect(res.summary).toBeNull();
    expect(calls.rebuild).toEqual([]);
  });

  it('missing columns → 400 before any write', async () => {
    const { service, calls } = fakePrisma();
    await expect(service.upload('a.csv', Buffer.from('code,time\nNV001,x\n'))).rejects.toBeInstanceOf(BadRequestException);
    expect(calls.transaction).toBe(0);
  });

  it('header only → 400', async () => {
    const { service } = fakePrisma();
    await expect(service.upload('a.csv', Buffer.from('staff_code,branch_code,punch_time,type\n'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('parseMapping', () => {
  it('defaults when empty, reads JSON, rejects junk', () => {
    expect(parseMapping(undefined).staff_code).toBe('staff_code');
    expect(parseMapping('{"staff_code":"Mã NV","punch_time":"Giờ","type":"Loại"}')).toEqual({
      staff_code: 'Mã NV',
      branch_code: undefined,
      punch_time: 'Giờ',
      type: 'Loại',
    });
    expect(() => parseMapping('nope')).toThrow(BadRequestException);
    expect(() => parseMapping('[1]')).toThrow(BadRequestException);
    expect(() => parseMapping('{"type":5}')).toThrow(BadRequestException);
  });
});
