import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { UploadKind } from '../generated/prisma/client.js';
import { UPLOAD_KINDS } from '../ingest/ingest.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { localDate, SummaryService } from '../summary/summary.service.js';
import { loadLookup } from '../ingest/lookup.js';
import { checkRows, DEFAULT_MAPPING, FIELDS, parseLocalTime, wordKey, type RawRecord } from '../ingest/parse.js';

export type ErrorStatusFilter = 'open' | 'fixed' | 'ignored';
const STATUSES: ErrorStatusFilter[] = ['open', 'fixed', 'ignored'];
const LIST_LIMIT = 1000;
const NO_ROW = 'Không tìm thấy dòng này.';

const REASON_TEXT: Record<string, string> = {
  missing_field: 'Thiếu mã nhân viên, giờ chấm hoặc Vào / Ra',
  unknown_staff: 'Mã nhân viên không có trong danh sách',
  unknown_branch: 'Mã chi nhánh không có trong danh sách',
  bad_time: 'Giờ chấm không đọc được hoặc không có thật',
  bad_type: 'Không rõ là chấm Vào hay chấm Ra',
  duplicate: 'Người này đã có lượt chấm đúng giờ đó',
  other_branch: 'Lượt chấm của cửa hàng khác',
};

/** Rows a trưởng cửa hàng may see and change: those of files their store sent. Everything for the owner. */
const within = (store?: number) => (store === undefined ? {} : { file: { branchId: store } });

/** What an unknown code is a code of. */
export type CodeKind = 'staff' | 'branch';
/** Rows that wait for the same answer: "whose code is this?" or "does this word mean Vào or Ra?". */
export type GroupKind = CodeKind | 'word';
const GROUPS = {
  staff: { reason: 'unknown_staff', field: 'staff_code' },
  branch: { reason: 'unknown_branch', field: 'branch_code' },
  word: { reason: 'bad_type', field: 'type' },
} as const;
const groupKey = (kind: GroupKind, text: string | undefined) => (kind === 'word' ? wordKey(text ?? '') : (text ?? '').trim());
/** Rows with a problem of their own, answered one by one. */
const SINGLE_REASONS = ['missing_field', 'bad_time'];

/** One code nobody knows yet, with the waiting rows behind it. Days are null when no row has a readable time. */
export type UnmappedCode = { kind: CodeKind; code: string; rows: number; branchCodes: string[]; firstDay: string | null; lastDay: string | null };
export type WaitingWord = { word: string; rows: number };
export type Questions = { codes: UnmappedCode[]; words: WaitingWord[]; known: { word: string; type: 'in' | 'out' }[] };
export type RetryResult = { fixed: number; duplicates: number; stillBad: number; summary: { from: string; to: string } | { error: string } | null };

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

const obj = (body: unknown) => {
  if (typeof body !== 'object' || body === null) throw new BadRequestException('Send a JSON object.');
  return body as Record<string, unknown>;
};

/** Body { word, type: "in" | "out" }. */
export function parseWordBody(body: unknown): { word: string; type: 'in' | 'out' } {
  const { word, type } = obj(body);
  const key = typeof word === 'string' ? wordKey(word) : '';
  if (!key || key.length > 50) throw new BadRequestException('word must be 1 to 50 characters.');
  if (type !== 'in' && type !== 'out') throw new BadRequestException('type must be "in" or "out".');
  return { word: key, type };
}

/** Body { kind: "staff" | "branch" | "word", value } = every row behind one question, or { ids: [1, 2] }. */
export function parseIgnoreBody(body: unknown): { ids: number[] } | { kind: GroupKind; value: string } {
  const { ids, kind, value } = obj(body);
  if (Array.isArray(ids)) {
    if (ids.length === 0 || ids.length > LIST_LIMIT || !ids.every((x) => Number.isInteger(x) && x > 0)) {
      throw new BadRequestException(`ids must be 1 to ${LIST_LIMIT} row numbers.`);
    }
    return { ids: ids as number[] };
  }
  if (typeof kind !== 'string' || !Object.hasOwn(GROUPS, kind) || typeof value !== 'string' || !value.trim()) {
    throw new BadRequestException('Send { ids } or { kind, value }.');
  }
  return { kind: kind as GroupKind, value };
}

@Injectable()
export class ErrorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: SummaryService,
  ) {}

  /** Open error rows per kind of file, e.g. { attendance: 177 }. Kinds with none are 0. */
  async openCounts(store?: number): Promise<Record<UploadKind, number>> {
    const rows = await this.prisma.$queryRaw<{ kind: UploadKind; n: number }[]>`
      SELECT f.kind::text AS kind, count(*)::int AS n
      FROM core.ingest_error e JOIN raw.upload_file f ON f.id = e.file_id
      WHERE e.status = 'open' AND (${store ?? null}::int IS NULL OR f.branch_id = ${store ?? null}::int)
      GROUP BY f.kind`;
    const out = Object.fromEntries(UPLOAD_KINDS.map((k) => [k, 0])) as Record<UploadKind, number>;
    for (const r of rows) out[r.kind] = r.n;
    return out;
  }

  /** For the menu: how many answers a person has to give. One per code and per word; the rows with a problem of their own are one more together. */
  async answers(store?: number): Promise<number> {
    const [{ codes, words }, single] = await Promise.all([
      this.questions(undefined, store),
      this.prisma.ingestError.count({ where: { status: 'open', reason: { in: SINGLE_REASONS }, ...within(store) } }),
    ]);
    return codes.length + words.length + (single > 0 ? 1 : 0);
  }

  /** `single`: only rows with a problem of their own, not the ones behind a question(). */
  async list(status?: ErrorStatusFilter, fileId?: number, kind?: UploadKind, single = false, store?: number) {
    const file = { ...(kind ? { kind } : {}), ...(store === undefined ? {} : { branchId: store }) };
    const rows = await this.prisma.ingestError.findMany({
      where: { ...(status ? { status } : {}), ...(fileId ? { fileId } : {}), ...(Object.keys(file).length ? { file } : {}), ...(single ? { reason: { in: SINGLE_REASONS } } : {}) },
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
  async setStatus(id: number, status: 'open' | 'ignored', store?: number) {
    const res = await this.prisma.ingestError.updateMany({
      where: { id, status: { in: ['open', 'ignored'] }, ...within(store) },
      data: { status },
    });
    if (res.count === 0) await this.notFoundOrFixed(id, store);
    return { id, status };
  }

  /**
   * Saves a corrected row: same checks as an upload, then the punch goes into core.punch
   * (with the original file id) and the error is marked fixed, in one transaction.
   * Then that day's summary is rebuilt. The original payload is kept as it was.
   * A trưởng cửa hàng can only add a punch of their own staff at their own store.
   * A punch we already have: nothing to add, so the row is set aside (ignored) and the answer says so.
   */
  async fix(id: number, record: RawRecord, store?: number) {
    const err = await this.prisma.ingestError.findUnique({ where: { id }, select: { fileId: true, status: true, file: { select: { branchId: true } } } });
    if (!err || (store !== undefined && err.file.branchId !== store)) throw new NotFoundException(NO_ROW);
    if (err.status === 'fixed') throw new BadRequestException('Dòng này đã được sửa rồi.');

    const lookup = await loadLookup(this.prisma);
    const { good, bad } = checkRows([record], DEFAULT_MAPPING, lookup);
    if (bad.length) {
      throw new BadRequestException({ message: 'Dòng này vẫn chưa đúng.', reason: bad[0].reason });
    }
    const p = good[0];
    if (store !== undefined && (p.branchId !== store || lookup.staff.get(record.staff_code)?.branchId !== store)) {
      throw new ForbiddenException('Bạn chỉ sửa được lượt chấm của nhân viên và cửa hàng mình.');
    }

    const status = await this.prisma.$transaction(async (tx) => {
      const done = await tx.punch.createManyAndReturn({
        data: [{ staffId: p.staffId, branchId: p.branchId, punchAt: p.punchAt, type: p.type, fileId: err.fileId }],
        skipDuplicates: true,
        select: { id: true },
      });
      const status = done.length === 0 ? ('ignored' as const) : ('fixed' as const);
      // Only one fix wins if two people press Save at the same time.
      const upd = await tx.ingestError.updateMany({
        where: { id, status: { in: ['open', 'ignored'] } },
        data: { status },
      });
      if (upd.count === 0) throw new BadRequestException('Dòng này đã được sửa rồi.');
      return status;
    });
    if (status === 'ignored') return { id, status, summary: null };

    const day = localDate(p.punchAt);
    let summary: Awaited<ReturnType<SummaryService['rebuild']>> | { error: string };
    try {
      summary = await this.summary.rebuild(day, day);
    } catch (e) {
      summary = { error: (e as Error).message };
    }
    return { id, status, summary };
  }

  /** The waiting rows as questions: one per unknown code and one per unknown word, most rows first. */
  async questions(fileId?: number, store?: number): Promise<Questions> {
    const [rows, known] = await Promise.all([
      this.prisma.ingestError.findMany({
        where: { status: 'open', reason: { in: Object.values(GROUPS).map((g) => g.reason) }, ...(fileId ? { fileId } : {}), ...within(store) },
        select: { reason: true, payload: true },
        orderBy: { id: 'asc' },
      }),
      this.prisma.typeWord.findMany({ select: { word: true, type: true }, orderBy: { word: 'asc' } }),
    ]);
    const words = new Map<string, WaitingWord>();
    const byCode = new Map<string, { kind: CodeKind; code: string; rows: number; branches: Set<string>; days: string[] }>();
    for (const r of rows) {
      const p = r.payload as RawRecord;
      if (r.reason === GROUPS.word.reason) {
        const key = groupKey('word', p.type);
        const w = words.get(key) ?? { word: p.type.trim(), rows: 0 }; // shown as the file writes it
        w.rows++;
        words.set(key, w);
        continue;
      }
      const kind: CodeKind = r.reason === GROUPS.staff.reason ? 'staff' : 'branch';
      const code = groupKey(kind, p[GROUPS[kind].field]);
      if (!code) continue;
      const g = byCode.get(`${kind}|${code}`) ?? { kind, code, rows: 0, branches: new Set<string>(), days: [] };
      g.rows++;
      if (p.branch_code?.trim()) g.branches.add(p.branch_code.trim());
      const at = parseLocalTime(p.punch_time ?? '');
      if (at) g.days.push(localDate(at));
      byCode.set(`${kind}|${code}`, g);
    }
    const codes = [...byCode.values()]
      .map(({ branches, days, ...g }) => {
        days.sort();
        return { ...g, branchCodes: [...branches].sort(), firstDay: days[0] ?? null, lastDay: days.at(-1) ?? null };
      })
      .sort((a, b) => b.rows - a.rows || a.code.localeCompare(b.code));
    return { codes, words: [...words.values()].sort((a, b) => b.rows - a.rows || a.word.localeCompare(b.word)), known };
  }

  /**
   * Remembers what a word means, for the waiting rows and every later file of every store (all stores use one format).
   * So a trưởng cửa hàng can answer a new word, but not change an answer that is already there.
   */
  async addWord(word: string, type: 'in' | 'out', store?: number): Promise<{ retry: RetryResult }> {
    if (store !== undefined) {
      const known = await this.prisma.typeWord.findUnique({ where: { word }, select: { type: true } });
      if (known && known.type !== type) throw new ConflictException(`"${word}" đã được nhớ là ${known.type === 'in' ? 'Vào' : 'Ra'}. Nếu chưa đúng, hãy hỏi chủ công ty.`);
    }
    await this.prisma.typeWord.upsert({ where: { word }, create: { word, type }, update: { type } });
    return { retry: await this.retry('word', word, store) };
  }

  /** New rows with this word are asked about again; punches already taken in stay. */
  async removeWord(word: string) {
    const res = await this.prisma.typeWord.deleteMany({ where: { word: wordKey(word) } });
    if (res.count === 0) throw new NotFoundException('Không tìm thấy chữ này.');
    return { word };
  }

  /** Sets aside many open rows at once: the listed ones, or all behind one question. */
  async ignoreMany(what: { ids: number[] } | { kind: GroupKind; value: string }, store?: number) {
    const ids = 'ids' in what ? what.ids : (await this.waiting(what.kind, what.value, store)).map((r) => r.id);
    const res = await this.prisma.ingestError.updateMany({ where: { id: { in: ids }, status: 'open', ...within(store) }, data: { status: 'ignored' } });
    return { ignored: res.count };
  }

  /** Every open row behind one question. */
  private async waiting(kind: GroupKind, value: string, store?: number) {
    const { reason, field } = GROUPS[kind];
    const open = await this.prisma.ingestError.findMany({
      where: { status: 'open', reason, ...within(store) },
      select: { id: true, fileId: true, payload: true, file: { select: { branchId: true } } },
      orderBy: { id: 'asc' },
    });
    const key = groupKey(kind, value);
    return open.filter((r) => groupKey(kind, (r.payload as RawRecord)[field]) === key);
  }

  /**
   * Checks every open row of a group again, after its code or word became known. Good rows become punches (fixed), punches we
   * already have are set aside, the others get their next problem as the reason and stay open. Then the new days are rebuilt.
   */
  async retry(kind: GroupKind, value: string, store?: number): Promise<RetryResult> {
    const rows = await this.waiting(kind, value, store);
    if (rows.length === 0) return { fixed: 0, duplicates: 0, stillBad: 0, summary: null };
    const { good: all, bad } = checkRows(rows.map((r) => r.payload as RawRecord), DEFAULT_MAPPING, await loadLookup(this.prisma));
    // In a file sent by one store, a row that turns out to be another store's is set aside, like on import.
    const elsewhere = (p: { rowNo: number; branchId: number }) => {
      const of = rows[p.rowNo - 1].file.branchId;
      return of !== null && of !== p.branchId;
    };
    const good = all.filter((p) => !elsewhere(p));

    const done = await this.prisma.$transaction(async (tx) => {
      const inserted = good.length
        ? await tx.punch.createManyAndReturn({
            data: good.map(({ rowNo, ...p }) => ({ ...p, fileId: rows[rowNo - 1].fileId })),
            skipDuplicates: true,
            select: { staffId: true, punchAt: true },
          })
        : [];
      const isNew = new Set(inserted.map((p) => `${p.staffId}|${p.punchAt.getTime()}`));
      const fixedIds: number[] = [];
      const next = new Map<string, number[]>(); // new reason → row ids
      const put = (why: string, rowNo: number) => next.set(why, [...(next.get(why) ?? []), rows[rowNo - 1].id]);
      for (const g of good) {
        if (isNew.has(`${g.staffId}|${g.punchAt.getTime()}`)) fixedIds.push(rows[g.rowNo - 1].id);
        else put('duplicate', g.rowNo);
      }
      for (const b of bad) put(b.reason, b.rowNo);
      for (const p of all) if (elsewhere(p)) put('other_branch', p.rowNo);
      const upd = await tx.ingestError.updateMany({ where: { id: { in: fixedIds }, status: 'open' }, data: { status: 'fixed' } });
      if (upd.count !== fixedIds.length) throw new BadRequestException('Có người vừa sửa các dòng này. Hãy tải lại trang rồi thử lại.');
      for (const [why, ids] of next) {
        const data = why === 'duplicate' || why === 'other_branch' ? { reason: why, status: 'ignored' as const } : { reason: why };
        await tx.ingestError.updateMany({ where: { id: { in: ids }, status: 'open' }, data });
      }
      return { days: inserted.map((p) => localDate(p.punchAt)).sort(), fixed: fixedIds.length, duplicates: next.get('duplicate')?.length ?? 0 };
    }, { timeout: 60_000 });

    let summary: RetryResult['summary'] = null;
    if (done.days.length) {
      try {
        summary = await this.summary.rebuild(done.days[0], done.days.at(-1)!);
      } catch (e) {
        summary = { error: (e as Error).message };
      }
    }
    return { fixed: done.fixed, duplicates: done.duplicates, stillBad: rows.length - done.fixed - done.duplicates - (all.length - good.length), summary };
  }

  private async notFoundOrFixed(id: number, store?: number): Promise<never> {
    const e = await this.prisma.ingestError.findUnique({ where: { id }, select: { status: true, file: { select: { branchId: true } } } });
    if (!e || (store !== undefined && e.file.branchId !== store)) throw new NotFoundException(NO_ROW);
    throw new BadRequestException('Dòng đã sửa thì không đổi được nữa.');
  }
}
