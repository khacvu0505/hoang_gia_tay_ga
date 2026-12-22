// File history (list by kind, detail, raw rows) on the local database over a READ-ONLY session (Postgres refuses any
// write). Skipped when Postgres, the uploaded data or the `kind` column (migration 20261220000000) is missing.
import 'dotenv/config';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SummaryService } from '../summary/summary.service.js';
import { parseKind } from './ingest.controller.js';
import { ErrorsService } from '../errors/errors.service.js';
import { IngestService } from './ingest.service.js';

let prisma: PrismaService | undefined;
let ingest: IngestService | undefined;
let fileId: number | undefined;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.searchParams.set('options', '-c default_transaction_read_only=on');
  process.env.DATABASE_URL = url.toString();
  prisma = new PrismaService();
  const [ro] = await prisma.$queryRaw<{ v: string }[]>`SELECT current_setting('default_transaction_read_only') AS v`;
  const [t] = await prisma.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass('core.app_user') IS NOT NULL AS ok`;
  if (!t.ok) throw new Error('the 2026-12-22 migrations have not run yet');
  if (ro.v !== 'on') throw new Error('session is not read-only');
  const [col] = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM information_schema.columns
    WHERE table_schema = 'raw' AND table_name = 'upload_file' AND column_name = 'kind'`;
  if (col.n === 0) throw new Error('migration not applied');
  ingest = new IngestService(prisma, new SummaryService(prisma));
  // The file with the most error rows: it exercises every status.
  const [f] = await prisma.$queryRaw<{ id: number }[]>`
    SELECT f.id FROM raw.upload_file f LEFT JOIN core.ingest_error e ON e.file_id = f.id
    GROUP BY f.id ORDER BY count(e.id) DESC, f.id LIMIT 1`;
  fileId = f?.id;
} catch {
  prisma = undefined;
}

describe('parseKind', () => {
  it('accepts known kinds and nothing; refuses others', () => {
    expect(parseKind(undefined)).toBeUndefined();
    expect(parseKind('attendance')).toBe('attendance');
    expect(() => parseKind('sales')).toThrow(BadRequestException);
  });
});

describe.skipIf(!prisma || !fileId)('IngestService file history (read-only)', () => {
  afterAll(() => prisma?.$disconnect());

  it('list by kind: every file today is attendance', async () => {
    const all = await ingest!.list();
    const att = await ingest!.list('attendance');
    expect(att.map((f) => f.id)).toEqual(all.map((f) => f.id));
    expect(att.every((f) => f.kind === 'attendance')).toBe(true);
  });

  it('detail matches direct counts', async () => {
    const d = await ingest!.detail(fileId!);
    const punches = await prisma!.punch.count({ where: { fileId } });
    const errs = await prisma!.ingestError.count({ where: { fileId } });
    expect(d.punches).toBe(punches);
    expect(d.errors.open + d.errors.fixed + d.errors.ignored).toBe(errs);
    expect(d.branches.reduce((a, b) => a + b.punches, 0)).toBe(punches);
    if (d.days) expect(d.days.from <= d.days.to).toBe(true);
  });

  it('rows: every stored row once; error rows carry their status and reason', async () => {
    const d = await ingest!.detail(fileId!);
    const all = await ingest!.rows(fileId!, 0, 200, false);
    expect(all.total).toBe(d.rows);
    const errOnly = await ingest!.rows(fileId!, 0, 200, true);
    expect(errOnly.total).toBe(d.errors.open + d.errors.fixed + d.errors.ignored);
    expect(errOnly.rows.every((r) => r.status !== 'imported' && r.reason)).toBe(true);
    const page2 = await ingest!.rows(fileId!, 1, 2, false);
    expect(page2.rows.map((r) => r.rowNo)).toEqual(all.rows.slice(1, 3).map((r) => r.rowNo));
  });

  it('open error counts per kind match a direct count', async () => {
    const counts = await new ErrorsService(prisma!, new SummaryService(prisma!)).openCounts();
    expect(counts.attendance).toBe(await prisma!.ingestError.count({ where: { status: 'open', file: { kind: 'attendance' } } }));
    expect(counts.attendance).toBe(await prisma!.ingestError.count({ where: { status: 'open' } })); // only one kind today
  });

  it('unknown file → 404', async () => {
    await expect(ingest!.detail(999_999)).rejects.toThrow(NotFoundException);
    await expect(ingest!.rows(999_999, 0, 10, false)).rejects.toThrow(NotFoundException);
  });
});
