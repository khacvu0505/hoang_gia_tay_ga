import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type UploadKind, type UploadMethod } from '../generated/prisma/client.js';
import { TZ } from '../summary/daily.sql.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { localDate, SummaryService } from '../summary/summary.service.js';
import {
  checkRows,
  DEFAULT_MAPPING,
  FIELDS,
  missingColumns,
  UploadFormatError,
  type BadRow,
  type ErrorReason,
  type Mapping,
  type ParsedFile,
  type RawRecord,
} from './parse.js';
import { loadLookup } from './lookup.js';
import { parseUpload } from './xlsx.js';

/** Kinds of file the app knows. Keep in step with the UploadKind enum in schema.prisma. */
export const UPLOAD_KINDS: readonly UploadKind[] = ['attendance', 'month_grid'];

export type FileDetail = {
  id: number;
  kind: UploadKind;
  method: UploadMethod;
  filename: string;
  uploadedAt: Date;
  rows: number;
  punches: number;
  errors: { open: number; fixed: number; ignored: number };
  /** First and last day of the punches this file added (Vietnam time); null when it added none. */
  days: { from: string; to: string } | null;
  staff: number;
  branches: { code: string; name: string; punches: number }[];
  /** Only a bảng công tháng: its marks still in use (a newer file of the month takes their place). days, staff and branches are then of the marks. */
  marks: { total: number; work: number; elsewhere: number; off: number } | null;
};

/** One stored row of the file as it was uploaded, and what happened to it. */
export type FileRawRow = {
  rowNo: number;
  payload: Record<string, string>;
  /** imported = became a punch; otherwise the error row's status. */
  status: 'imported' | 'open' | 'fixed' | 'ignored';
  reason: string | null;
};

/** The start of a file, for picking columns before the real upload. */
export type UploadPreview = { headers: string[]; rows: string[][]; total: number };
const PREVIEW_ROWS = 5;

export type UploadResult = {
  fileId: number;
  rows: number;
  inserted: number;
  /** Rows someone must look at. Not in here: `duplicates`, punches we already had. */
  errors: number;
  duplicates: number;
  byReason: Partial<Record<ErrorReason, number>>;
  /** Summary rebuilt for the dates in this file. null = no new punches. { error } = rebuild failed; press Recalculate. */
  summary: { from: string; to: string; staffDays: number; branchDays: number } | { error: string } | null;
};

/** Who sent a file. */
export type Sender = { userId: number };
const NOT_FOUND = 'Không tìm thấy file này.';

/** `repeated`: exactly these rows came before; nothing changed. */
export type ReceiveResult = UploadResult & { repeated: boolean };

/**
 * Error rows are shown and fixed by field name (staff_code, …), whatever the file calls its columns ("Mã NV").
 * The row as sent stays in raw.attendance_row.
 */
function withFieldNames(payload: RawRecord, mapping: Mapping): RawRecord {
  const out = { ...payload };
  for (const f of FIELDS) {
    const col = mapping[f];
    out[f] = col ? (payload[col] ?? '') : '';
  }
  return out;
}

/** A file we cannot read is the sender's problem (400), not a server error. */
async function readFile(bytes: Buffer): Promise<ParsedFile> {
  try {
    return await parseUpload(bytes);
  } catch (e) {
    if (e instanceof UploadFormatError) throw new BadRequestException(e.message);
    throw e;
  }
}

@Injectable()
export class IngestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: SummaryService,
  ) {}

  /** Reads the file with the same code as upload(), and saves nothing. */
  async preview(bytes: Buffer): Promise<UploadPreview> {
    const { headers, records } = await readFile(bytes);
    return { headers, rows: records.slice(0, PREVIEW_ROWS).map((r) => headers.map((h) => r[h] ?? '')), total: records.length };
  }

  /**
   * CSV or .xlsx → raw (every row as text) → checks → core.punch or core.ingest_error, all in one transaction.
   * The same file (same bytes) twice is refused, so a re-upload changes nothing.
   */
  async upload(filename: string, bytes: Buffer, mapping: Mapping = DEFAULT_MAPPING, by?: Sender): Promise<UploadResult> {
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const existing = await this.prisma.uploadFile.findUnique({ where: { sha256 }, select: { id: true } });
    if (existing) throw this.alreadyUploaded(existing.id);

    const parsed = await readFile(bytes);
    const missing = missingColumns(parsed.headers, mapping);
    if (missing.length) {
      throw new BadRequestException(`File thiếu cột: ${missing.join(', ')}. Các cột trong file: ${parsed.headers.join(', ')}.`);
    }
    if (parsed.records.length === 0) throw new BadRequestException('File chỉ có dòng tiêu đề, không có lượt chấm nào.');
    return this.save({ filename, sha256, method: 'file', by }, parsed, mapping);
  }

  /**
   * Rows sent by a machine or another software (POST /ingest/attendance): same checks, raw copy and error queue as a file.
   * - The same rows again → nothing is written, `repeated` is true (a retry after a lost answer is normal, not an error).
   */
  async receive(sender: string, records: RawRecord[]): Promise<ReceiveResult> {
    const sha256 = createHash('sha256').update(`api:${JSON.stringify(records)}`).digest('hex');
    const nothing = (fileId: number): ReceiveResult => ({
      fileId, repeated: true, rows: records.length, inserted: 0, errors: 0, duplicates: 0, byReason: {}, summary: null,
    });
    const existing = await this.prisma.uploadFile.findUnique({ where: { sha256 }, select: { id: true } });
    if (existing) return nothing(existing.id);
    try {
      const res = await this.save({ filename: sender, sha256, method: 'api' }, { headers: [...FIELDS], records }, DEFAULT_MAPPING);
      return { ...res, repeated: false };
    } catch (e) {
      const fileId = e instanceof ConflictException ? (e.getResponse() as { fileId?: number }).fileId : undefined;
      if (fileId !== undefined) return nothing(fileId); // the same rows arrived twice at the same moment
      throw e;
    }
  }

  private async save(
    source: { filename: string; sha256: string; method: UploadMethod; by?: Sender },
    parsed: ParsedFile,
    mapping: Mapping,
  ): Promise<UploadResult> {
    const { filename, sha256, method, by } = source;
    const { good, bad } = checkRows(parsed.records, mapping, await loadLookup(this.prisma));

    let result: Omit<UploadResult, 'summary'> & { dates: string[] };
    try {
      result = await this.prisma.$transaction(
        async (tx) => {
          const file = await tx.uploadFile.create({
            data: { filename, sha256, rowCount: parsed.records.length, kind: 'attendance', method, uploadedBy: by?.userId },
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
              data: allBad.map((b) => ({
                fileId: file.id,
                rowNo: b.rowNo,
                reason: b.reason,
                payload: withFieldNames(b.payload, mapping),
                // Files and machines often repeat what we have; that needs no one's time.
                status: b.reason === 'duplicate' ? ('ignored' as const) : ('open' as const),
              })),
            });
          }

          const open = allBad.filter((b) => b.reason !== 'duplicate');
          const byReason: UploadResult['byReason'] = {};
          for (const b of open) byReason[b.reason] = (byReason[b.reason] ?? 0) + 1;
          const dates = inserted.map((p) => localDate(p.punchAt)).sort();
          return {
            fileId: file.id,
            rows: parsed.records.length,
            inserted: inserted.length,
            errors: open.length,
            duplicates: allBad.length - open.length,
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
      where: { kind },
      orderBy: { id: 'desc' },
      take: 200,
      select: {
        id: true,
        kind: true,
        method: true,
        filename: true,
        uploadedAt: true,
        rowCount: true,
        _count: { select: { punches: true, marks: true } },
        errors: { select: { status: true } },
      },
    });
    return files.map((f) => ({
      id: f.id,
      kind: f.kind,
      method: f.method,
      filename: f.filename,
      uploadedAt: f.uploadedAt,
      rows: f.rowCount,
      punches: f._count.punches,
      marks: f._count.marks,
      errorsOpen: f.errors.filter((e) => e.status === 'open').length,
      errorsTotal: f.errors.length,
    }));
  }

  /** One file: what it added, which days and branches it covers, and how its error rows were handled. */
  async detail(id: number): Promise<FileDetail> {
    const file = await this.prisma.uploadFile.findUnique({
      where: { id },
      select: { id: true, kind: true, method: true, filename: true, uploadedAt: true, rowCount: true },
    });
    if (!file) throw new NotFoundException(NOT_FOUND);
    if (file.kind === 'month_grid') return this.monthDetail(file);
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
      method: file.method,
      filename: file.filename,
      uploadedAt: file.uploadedAt,
      rows: file.rowCount,
      punches: t?.punches ?? 0,
      errors: { open: count('open'), fixed: count('fixed'), ignored: count('ignored') },
      days: t?.from && t.to ? { from: t.from, to: t.to } : null,
      staff: t?.staff ?? 0,
      branches,
      marks: null,
    };
  }

  private async monthDetail({ rowCount, ...file }: { id: number; kind: UploadKind; method: UploadMethod; filename: string; uploadedAt: Date; rowCount: number }): Promise<FileDetail> {
    const [[t], branches] = await Promise.all([
      this.prisma.$queryRaw<{ total: number; work: number; elsewhere: number; off: number; staff: number; from: string | null; to: string | null }[]>`
        SELECT count(*)::int AS total, count(DISTINCT staff_id)::int AS staff,
               COALESCE(sum(CASE kind WHEN 'full' THEN 1 WHEN 'half' THEN 0.5 ELSE 0 END) FILTER (WHERE branch_id = grid_branch_id), 0)::float8 AS work,
               count(*) FILTER (WHERE kind IN ('full', 'half') AND branch_id <> grid_branch_id)::int AS elsewhere,
               count(*) FILTER (WHERE kind = 'off')::int AS off,
               to_char(min(date), 'YYYY-MM-DD') AS "from", to_char(max(date), 'YYYY-MM-DD') AS "to"
        FROM (
          -- "Theo máy": the punches say it, as in counted() of month.choices.ts; without a punch it is no working day
          SELECT k.staff_id, k.date, k.grid_branch_id,
                 CASE WHEN k.choice IS DISTINCT FROM 'machine' THEN k.kind::text WHEN p.branch_id IS NOT NULL THEN 'full' END AS kind,
                 CASE WHEN k.choice IS DISTINCT FROM 'machine' THEN k.branch_id ELSE p.branch_id END AS branch_id
          FROM core.day_mark k
          LEFT JOIN LATERAL (
            SELECT x.branch_id FROM core.punch x
            WHERE k.choice = 'machine' AND x.staff_id = k.staff_id
              AND x.punch_at >= (k.date::timestamp AT TIME ZONE ${TZ}) AND x.punch_at < ((k.date + 1)::timestamp AT TIME ZONE ${TZ})
            ORDER BY x.punch_at LIMIT 1
          ) p ON true
          WHERE k.file_id = ${file.id}
        ) d`,
      this.prisma.$queryRaw<FileDetail['branches']>`
        SELECT b.code, b.name, 0 AS punches
        FROM core.branch b WHERE EXISTS (SELECT 1 FROM core.day_mark m WHERE m.file_id = ${file.id} AND m.grid_branch_id = b.id)
        ORDER BY b.code`,
    ]);
    return {
      ...file,
      rows: rowCount,
      punches: 0,
      errors: { open: 0, fixed: 0, ignored: 0 },
      days: t.from && t.to ? { from: t.from, to: t.to } : null,
      staff: t.staff,
      branches,
      marks: { total: t.total, work: t.work, elsewhere: t.elsewhere, off: t.off },
    };
  }

  /** Stored rows of a file, as uploaded, with what happened to each. `onlyErrors` keeps rows that became error rows. */
  async rows(id: number, offset: number, limit: number, onlyErrors: boolean): Promise<{ total: number; rows: FileRawRow[] }> {
    const file = await this.prisma.uploadFile.findUnique({ where: { id }, select: { id: true } });
    if (!file) throw new NotFoundException(NOT_FOUND);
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
    return new ConflictException({ message: 'File này đã được nhập rồi. Không có gì thay đổi.', fileId });
  }
}
