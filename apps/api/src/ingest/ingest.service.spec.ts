// Uses a fake Prisma: these tests never touch a database.
import { readFileSync } from 'node:fs';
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

const aliases = [{ kind: 'staff', code: '0001', staffId: 1, branchId: null }, { kind: 'branch', code: 'Q1', staffId: null, branchId: 1 }];

function fakePrisma(opts: { existingFileId?: number; punchInDb?: Date; rebuildFails?: boolean } = {}) {
  const calls = { files: [] as unknown[], transaction: 0, punches: [] as unknown[], errors: [] as unknown[], raw: [] as unknown[], rebuild: [] as string[][] };
  const tx = {
    uploadFile: { create: async ({ data }: { data: unknown }) => (calls.files.push(data), { id: 7 }) },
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
    branch: { findMany: async () => [{ id: 1, code: 'CN01' }, { id: 2, code: 'CN02' }] },
    codeAlias: { findMany: async () => aliases },
    typeWord: { findMany: async () => [{ word: 'in1', type: 'in' }] },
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

describe('IngestService with .xlsx', () => {
  const XLSX = readFileSync(new URL('../../test/fixtures/vietnamese-title.xlsx', import.meta.url));
  const mapping = parseMapping('{"staff_code":"Mã NV","punch_time":"Thời gian","type":"Loại"}');

  it('preview: headers, first rows in column order, total; writes nothing', async () => {
    const { service, calls } = fakePrisma();
    const p = await service.preview(XLSX);
    expect(p.headers.slice(0, 4)).toEqual(['Mã NV', 'Họ tên', 'Thời gian', 'Loại']);
    expect(p.rows[0].slice(0, 4)).toEqual(['NV001', 'Nguyễn Văn A', '21/12/2026 7:05', 'Vào']);
    expect(p.total).toBe(3);
    expect(calls.transaction).toBe(0);
  });

  it('preview: an unreadable file is a 400', async () => {
    const { service } = fakePrisma();
    await expect(service.preview(XLSX.subarray(0, 1500))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('upload: good rows go in; an error row also gets the field names the fix form uses', async () => {
    const { service, calls } = fakePrisma();
    const res = await service.upload('cham-cong.xlsx', XLSX, mapping);
    expect(res).toMatchObject({ rows: 3, inserted: 2, errors: 1, byReason: { unknown_staff: 1 } });
    expect(calls.errors).toMatchObject([
      { rowNo: 3, payload: { staff_code: 'NV999', branch_code: '', punch_time: '21/12/2026 7:10', type: 'Vào', 'Mã NV': 'NV999' } },
    ]);
    expect(calls.raw[2]).not.toHaveProperty('payload.staff_code'); // the raw copy stays as sent
  });
});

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
      errors: 1,
      duplicates: 1,
      otherStore: 0,
      byReason: { unknown_staff: 1 },
      summary: { from: '2026-12-07', to: '2026-12-07', staffDays: 1, branchDays: 1 },
    });
    expect(calls.rebuild).toEqual([['2026-12-07', '2026-12-07']]);
    expect(calls.raw).toHaveLength(3);
    expect(calls.errors).toMatchObject([
      { fileId: 7, rowNo: 1, reason: 'duplicate', status: 'ignored' }, // needs no one's time
      { fileId: 7, rowNo: 3, reason: 'unknown_staff', status: 'open' },
    ]);
  });

  it('understands a word that was explained before', async () => {
    const { service, calls } = fakePrisma();
    const res = await service.upload('a.csv', Buffer.from('staff_code,branch_code,punch_time,type\nNV001,CN01,2026-12-07 07:00:00,IN1\n'));
    expect(res).toMatchObject({ inserted: 1, errors: 0 });
    expect(calls.punches).toMatchObject([{ type: 'in' }]);
  });

  describe('sent by a trưởng cửa hàng', () => {
    const H = 'staff_code,branch_code,punch_time,type\n';
    const by = { userId: 5, store: 1 };
    it('rows of another store are set aside; the file belongs to the store', async () => {
      const { service, calls } = fakePrisma();
      const res = await service.upload('a.csv', Buffer.from(`${H}NV001,CN01,2026-12-07 07:00:00,in\nNV001,CN02,2026-12-07 08:00:00,in\nNV999,CN02,2026-12-07 08:00:00,in\n`), undefined, by);
      expect(res).toMatchObject({ inserted: 1, errors: 0, otherStore: 2, byReason: {} });
      expect(calls.punches).toMatchObject([{ branchId: 1 }]);
      expect(calls.errors).toMatchObject([{ rowNo: 2, reason: 'other_branch', status: 'ignored' }, { rowNo: 3, reason: 'other_branch', status: 'ignored' }]);
      expect(calls.files).toMatchObject([{ uploadedBy: 5, branchId: 1 }]);
    });
    it('a file with nothing for this store is refused before any write', async () => {
      const { service, calls } = fakePrisma();
      await expect(service.upload('a.csv', Buffer.from(`${H}NV001,CN02,2026-12-07 08:00:00,in\n`), undefined, by)).rejects.toBeInstanceOf(BadRequestException);
      expect(calls.transaction).toBe(0);
    });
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

describe('IngestService.receive (API)', () => {
  const rows = [
    { staff_code: 'NV001', branch_code: 'CN01', punch_time: '2026-12-07 07:10:00', type: 'in' }, // already in the DB
    { staff_code: '0001', branch_code: 'Q1', punch_time: '2026-12-07 17:40:00', type: 'out' }, // other codes of NV001 and CN01
    { staff_code: 'NV999', branch_code: 'CN01', punch_time: '2026-12-07 07:00:00', type: 'in' },
  ];

  it('a punch we already have is an ignored row, not an open error; other codes are understood', async () => {
    const { service, calls } = fakePrisma({ punchInDb: new Date('2026-12-07T00:10:00Z') });
    const res = await service.receive('Máy CN01', rows);
    expect(res).toMatchObject({ fileId: 7, repeated: false, rows: 3, inserted: 1, duplicates: 1, errors: 1, byReason: { unknown_staff: 1 } });
    expect(res.byReason).not.toHaveProperty('duplicate');
    expect(calls.errors).toMatchObject([
      { rowNo: 1, reason: 'duplicate', status: 'ignored' },
      { rowNo: 3, reason: 'unknown_staff', status: 'open' },
    ]);
    expect(calls.punches).toMatchObject([{ staffId: 1 }, { staffId: 1, branchId: 1, type: 'out' }]);
  });

  it('the same rows again: nothing written, no error', async () => {
    const { service, calls } = fakePrisma({ existingFileId: 3 });
    expect(await service.receive('Máy CN01', rows)).toMatchObject({ fileId: 3, repeated: true, inserted: 0 });
    expect(calls.transaction).toBe(0);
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
