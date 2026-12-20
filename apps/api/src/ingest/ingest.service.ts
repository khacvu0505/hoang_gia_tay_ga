import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type UploadKind } from '../generated/prisma/client.js';
import { TZ } from '../summary/daily.sql.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { localDate, SummaryService } from '../summary/summary.service.js';
import {
  checkRows,
  DEFAULT_MAPPING,
  missingColumns,
  parseCsv,
  UploadFormatError,
  type BadRow,
  type ErrorReason,
  type Mapping,
} from './parse.js';

/** Kinds of file the app knows. Keep in step with the UploadKind enum in schema.prisma. */
export const UPLOAD_KINDS: readonly UploadKind[] = ['attendance'];

export type FileDetail = {
  id: number;
  kind: UploadKind;
  filename: string;
  uploadedAt: Date;
  rows: number;
  punches: number;
  errors: { open: number; fixed: number; ignored: number };
  /** First and last day of the punches this file added (Vietnam time); null when it added none. */
  days: { from: string; to: string } | null;
  staff: number;
  branches: { code: string; name: string; punches: number }[];
};

/** One stored row of the file as it was uploaded, and what happened to it. */
export type FileRawRow = {
  rowNo: number;
  payload: Record<string, string>;
  /** imported = became a punch; otherwise the error row's status. */
  status: 'imported' | 'open' | 'fixed' | 'ignored';
  reason: string | null;
};

export type UploadResult = {
  fileId: number;
  rows: number;
  inserted: number;
  errors: number;
  byReason: Partial<Record<ErrorReason, number>>;
  /** Summary rebuilt for the dates in this file. null = no new punches. { error } = rebuild failed; press Recalculate. */
  summary: { from: string; to: string; staffDays: number; branchDays: number } | { error: string } | null;
};

@Injectable()
export class IngestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: SummaryService,
  ) {}

  /**
   * CSV → raw (exact copy) → checks → core.punch or core.ingest_error, all in one transaction.
   * The same file (same bytes) twice is refused, so a re-upload changes nothing.
   */
  async upload(filename: string, bytes: Buffer, mapping: Mapping = DEFAULT_MAPPING): Promise<UploadResult> {
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const existing = await this.prisma.uploadFile.findUnique({ where: { sha256 }, select: { id: true } });
    if (existing) throw this.alreadyUploaded(existing.id);

    let parsed: ReturnType<typeof parseCsv>;
    try {
      parsed = parseCsv(bytes);
    } catch (e) {
      if (e instanceof UploadFormatError) throw new BadRequestException(e.message);
      throw e;
    }
    const missing = missingColumns(parsed.headers, mapping);
    if (missing.length) {
      throw new BadRequestException(`Missing columns: ${missing.join(', ')}. File has: ${parsed.headers.join(', ')}`);
    }
    if (parsed.records.length === 0) throw new BadRequestException('The file has a header but no rows.');

    const [staff, branches] = await Promise.all([
      this.prisma.staff.findMany({ select: { id: true, code: true, branchId: true } }),
      this.prisma.branch.findMany({ select: { id: true, code: true } }),
    ]);
    const { good, bad } = checkRows(parsed.records, mapping, {
      staff: new Map(staff.map((s) => [s.code, { id: s.id, branchId: s.branchId }])),
      branches: new Map(branches.map((b) => [b.code, b.id])),
    });

    let result: Omit<UploadResult, 'summary'> & { dates: string[] };
    try {
      result = await this.prisma.$transaction(
        async (tx) => {
          const file = await tx.uploadFile.create({
            data: { filename, sha256, rowCount: parsed.records.length, kind: 'attendance' },
            select: { id: true },
          });
          await tx.attendanceRow.createMany({
            data: parsed.records.map((payload, i) => ({ fileId: file.id, rowNo: i + 1, payload })),
          });

          // Punches already in the database (e.g. two files that overlap) are skipped and reported.
          const inserted = good.length
            ? await tx.punch.createManyAndReturn({
                data: good.map(({ rowNo: _rowNo, ...p }) => ({ ...p, fileId: file.id })),
                skipDuplicates: true,
                select: { staffId: true, punchAt: true },
              })
            : [];
          const done = new Set(inserted.map((p) => `${p.staffId}|${p.punchAt.getTime()}`));
          const dupInDb: BadRow[] = good
            .filter((p) => !done.has(`${p.staffId}|${p.punchAt.getTime()}`))
            .map((p) => ({ rowNo: p.rowNo, reason: 'duplicate', payload: parsed.records[p.rowNo - 1] }));

          const allBad = [...bad, ...dupInDb].sort((a, b) => a.rowNo - b.rowNo);
          if (allBad.length) {
            await tx.ingestError.createMany({
              data: allBad.map((b) => ({ fileId: file.id, rowNo: b.rowNo, reason: b.reason, payload: b.payload })),
            });
          }

          const byReason: UploadResult['byReason'] = {};
          for (const b of allBad) byReason[b.reason] = (byReason[b.reason] ?? 0) + 1;
          const dates = inserted.map((p) => localDate(p.punchAt)).sort();
          return {
            fileId: file.id,
            rows: parsed.records.length,
            inserted: inserted.length,
            errors: allBad.length,
            byReason,
            dates: dates.length ? [dates[0], dates[dates.length - 1]] : [],
          };
        },
        { timeout: 60_000 },
      );
    } catch (e) {
      // Two uploads of the same file at the same moment: the unique sha256 stops the second one.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const again = await this.prisma.uploadFile.findUnique({ where: { sha256 }, select: { id: true } });
        if (again) throw this.alreadyUploaded(again.id);
      }
      throw e;
    }

    // The upload is saved either way; a failed rebuild only means the dashboard is behind until Recalculate.
    const { dates, ...out } = result;
    let summary: UploadResult['summary'] = null;
    if (dates.length) {
      try {
        summary = await this.summary.rebuild(dates[0], dates[1]);
      } catch (e) {
        summary = { error: (e as Error).message };
      }
    }
    return { ...out, summary };
  }

  async list(kind?: UploadKind) {
    const files = await this.prisma.uploadFile.findMany({
      where: kind ? { kind } : undefined,
      orderBy: { id: 'desc' },
      take: 200,
      select: {
        id: true,
        kind: true,
        filename: true,
        uploadedAt: true,
        rowCount: true,
        _count: { select: { punches: true } },
        errors: { select: { status: true } },
      },
    });
    return files.map((f) => ({
      id: f.id,
      kind: f.kind,
      filename: f.filename,
      uploadedAt: f.uploadedAt,
      rows: f.rowCount,
      punches: f._count.punches,
      errorsOpen: f.errors.filter((e) => e.status === 'open').length,
      errorsTotal: f.errors.length,
    }));
  }

  /** One file: what it added, which days and branches it covers, and how its error rows were handled. */
  async detail(id: number): Promise<FileDetail> {
    const file = await this.prisma.uploadFile.findUnique({
      where: { id },
      select: { id: true, kind: true, filename: true, uploadedAt: true, rowCount: true },
    });
    if (!file) throw new NotFoundException(`File #${id} not found.`);
    const [errors, totals, branches] = await Promise.all([
      this.prisma.ingestError.groupBy({ by: ['status'], where: { fileId: id }, _count: { _all: true } }),
      this.prisma.$queryRaw<{ punches: number; staff: number; from: string | null; to: string | null }[]>`
        SELECT count(*)::int AS punches, count(DISTINCT staff_id)::int AS staff,
               to_char(min(punch_at AT TIME ZONE ${TZ}), 'YYYY-MM-DD') AS "from",
               to_char(max(punch_at AT TIME ZONE ${TZ}), 'YYYY-MM-DD') AS "to"
        FROM core.punch WHERE file_id = ${id}`,
      this.prisma.$queryRaw<FileDetail['branches']>`
        SELECT b.code, b.name, count(*)::int AS punches
        FROM core.punch p JOIN core.branch b ON b.id = p.branch_id
        WHERE p.file_id = ${id}
        GROUP BY b.id, b.code, b.name ORDER BY b.code`,
    ]);
    const count = (s: string) => errors.find((e) => e.status === s)?._count._all ?? 0;
    const t = totals[0];
    return {
      id: file.id,
      kind: file.kind,
      filename: file.filename,
      uploadedAt: file.uploadedAt,
      rows: file.rowCount,
      punches: t?.punches ?? 0,
      errors: { open: count('open'), fixed: count('fixed'), ignored: count('ignored') },
      days: t?.from && t.to ? { from: t.from, to: t.to } : null,
      staff: t?.staff ?? 0,
      branches,
    };
  }

  /** Stored rows of a file, as uploaded, with what happened to each. `onlyErrors` keeps rows that became error rows. */
  async rows(id: number, offset: number, limit: number, onlyErrors: boolean): Promise<{ total: number; rows: FileRawRow[] }> {
    const exists = await this.prisma.uploadFile.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException(`File #${id} not found.`);
    const filter = onlyErrors ? Prisma.sql`AND e.status IS NOT NULL` : Prisma.empty;
    const [rows, total] = await Promise.all([
      this.prisma.$queryRaw<FileRawRow[]>`
        SELECT r.row_no AS "rowNo", r.payload, COALESCE(e.status::text, 'imported') AS status, e.reason
        FROM raw.attendance_row r
        LEFT JOIN LATERAL (
          SELECT status, reason FROM core.ingest_error x WHERE x.file_id = r.file_id AND x.row_no = r.row_no LIMIT 1
        ) e ON true
        WHERE r.file_id = ${id} ${filter}
        ORDER BY r.row_no
        OFFSET ${offset} LIMIT ${limit}`,
      this.prisma.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n
        FROM raw.attendance_row r
        LEFT JOIN LATERAL (
          SELECT status FROM core.ingest_error x WHERE x.file_id = r.file_id AND x.row_no = r.row_no LIMIT 1
        ) e ON true
        WHERE r.file_id = ${id} ${filter}`,
    ]);
    return { total: total[0]?.n ?? 0, rows };
  }

  private alreadyUploaded(fileId: number) {
    return new ConflictException({ message: 'This file was already uploaded. Nothing changed.', fileId });
  }
}
