import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { UploadKind } from '../generated/prisma/client.js';
import { UPLOAD_KINDS } from '../ingest/ingest.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { localDate, SummaryService } from '../summary/summary.service.js';
import { checkRows, DEFAULT_MAPPING, FIELDS, type RawRecord } from '../ingest/parse.js';

export type ErrorStatusFilter = 'open' | 'fixed' | 'ignored';
const STATUSES: ErrorStatusFilter[] = ['open', 'fixed', 'ignored'];
const LIST_LIMIT = 1000;

const REASON_TEXT: Record<string, string> = {
  missing_field: 'Thiếu dữ liệu (mã NV, giờ hoặc loại)',
  unknown_staff: 'Mã nhân viên không có trong danh sách',
  unknown_branch: 'Mã chi nhánh không có trong danh sách',
  bad_time: 'Giờ chấm sai định dạng hoặc không có thật',
  bad_type: 'Loại không phải "in" hoặc "out"',
  duplicate: 'Trùng: cùng nhân viên, cùng giờ đã có',
};

export function parseStatus(v: unknown): ErrorStatusFilter | undefined {
  if (v === undefined || v === '') return undefined;
  if (typeof v === 'string' && (STATUSES as string[]).includes(v)) return v as ErrorStatusFilter;
  throw new BadRequestException(`status must be one of: ${STATUSES.join(', ')}.`);
}

/** The corrected row from the error-queue form. Every field is text, like a CSV line. */
export function parseFixBody(body: unknown): RawRecord {
  if (typeof body !== 'object' || body === null) throw new BadRequestException('Send a JSON object.');
  const b = body as Record<string, unknown>;
  const out: RawRecord = {};
  for (const f of FIELDS) {
    const v = b[f] ?? '';
    if (typeof v !== 'string') throw new BadRequestException(`${f} must be text.`);
    out[f] = v.trim();
  }
  return out;
}

@Injectable()
export class ErrorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: SummaryService,
  ) {}

  /** Open error rows per kind of file, e.g. { attendance: 177 }. Kinds with none are 0. */
  async openCounts(): Promise<Record<UploadKind, number>> {
    const rows = await this.prisma.$queryRaw<{ kind: UploadKind; n: number }[]>`
      SELECT f.kind::text AS kind, count(*)::int AS n
      FROM core.ingest_error e JOIN raw.upload_file f ON f.id = e.file_id
      WHERE e.status = 'open'
      GROUP BY f.kind`;
    const out = Object.fromEntries(UPLOAD_KINDS.map((k) => [k, 0])) as Record<UploadKind, number>;
    for (const r of rows) out[r.kind] = r.n;
    return out;
  }

  async list(status?: ErrorStatusFilter, fileId?: number, kind?: UploadKind) {
    const rows = await this.prisma.ingestError.findMany({
      where: { ...(status ? { status } : {}), ...(fileId ? { fileId } : {}), ...(kind ? { file: { kind } } : {}) },
      orderBy: [{ fileId: 'desc' }, { rowNo: 'asc' }],
      take: LIST_LIMIT,
      include: { file: { select: { filename: true, kind: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      kind: r.file.kind,
      fileId: r.fileId,
      filename: r.file.filename,
      rowNo: r.rowNo,
      reason: r.reason,
      reasonText: REASON_TEXT[r.reason] ?? r.reason,
      payload: r.payload,
      status: r.status,
    }));
  }

  /** Ignore a row, or open it again. "fixed" is only set by fix(), because it adds a punch. */
  async setStatus(id: number, status: 'open' | 'ignored') {
    const res = await this.prisma.ingestError.updateMany({
      where: { id, status: { in: ['open', 'ignored'] } },
      data: { status },
    });
    if (res.count === 0) await this.notFoundOrFixed(id);
    return { id, status };
  }

  /**
   * Saves a corrected row: same checks as an upload, then the punch goes into core.punch
   * (with the original file id) and the error is marked fixed, in one transaction.
   * Then that day's summary is rebuilt. The original payload is kept as it was.
   */
  async fix(id: number, record: RawRecord) {
    const err = await this.prisma.ingestError.findUnique({ where: { id }, select: { fileId: true, status: true } });
    if (!err) throw new NotFoundException(`No error row ${id}.`);
    if (err.status === 'fixed') throw new BadRequestException('This row is already fixed.');

    const [staff, branches] = await Promise.all([
      this.prisma.staff.findMany({ select: { id: true, code: true, branchId: true } }),
      this.prisma.branch.findMany({ select: { id: true, code: true } }),
    ]);
    const { good, bad } = checkRows([record], DEFAULT_MAPPING, {
      staff: new Map(staff.map((s) => [s.code, { id: s.id, branchId: s.branchId }])),
      branches: new Map(branches.map((b) => [b.code, b.id])),
    });
    if (bad.length) {
      throw new BadRequestException({ message: 'The corrected row still has a problem.', reason: bad[0].reason });
    }
    const p = good[0];

    await this.prisma.$transaction(async (tx) => {
      const done = await tx.punch.createManyAndReturn({
        data: [{ staffId: p.staffId, branchId: p.branchId, punchAt: p.punchAt, type: p.type, fileId: err.fileId }],
        skipDuplicates: true,
        select: { id: true },
      });
      if (done.length === 0) {
        throw new BadRequestException({ message: 'This staff already has a punch at that exact time.', reason: 'duplicate' });
      }
      // Only one fix wins if two people press Save at the same time.
      const upd = await tx.ingestError.updateMany({
        where: { id, status: { in: ['open', 'ignored'] } },
        data: { status: 'fixed' },
      });
      if (upd.count === 0) throw new BadRequestException('This row is already fixed.');
    });

    const day = localDate(p.punchAt);
    let summary: Awaited<ReturnType<SummaryService['rebuild']>> | { error: string };
    try {
      summary = await this.summary.rebuild(day, day);
    } catch (e) {
      summary = { error: (e as Error).message };
    }
    return { id, status: 'fixed' as const, summary };
  }

  private async notFoundOrFixed(id: number): Promise<never> {
    const e = await this.prisma.ingestError.findUnique({ where: { id }, select: { status: true } });
    if (!e) throw new NotFoundException(`No error row ${id}.`);
    throw new BadRequestException('A fixed row cannot change status.');
  }
}
