// Reads the photos found on Drive, within a monthly limit, then hands them to the ledger. Runs after every scan.
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { vnDay } from '../reports/schedule.js';
import { Drive, DriveError } from './drive.js';
import { LedgerService } from './ledger.service.js';
import type { PhotoKind } from '../generated/prisma/client.js';
import { costUsd, MODEL, Reader, ReaderAgain, ReaderStop, SORT_MODEL, sortedKind } from './reader.js';

const AT_ONCE = 4;
/** After this many failures a photo waits for a person. */
const MAX_FAILURES = 3;
/** So many calls lost in one run means the other side is down: stop and wait for the next scan. */
const MAX_LOST = 5;
const DEFAULT_LIMIT_USD = 10;
/** A sổ thu page is read twice: most of its lines have no hóa đơn to compare with. */
const NEEDED = { so_thu: 2, hoa_don: 1 } as const;

@Injectable()
export class ReadingService {
  private readonly log = new Logger('Reading');
  private running: Promise<void> | null = null;
  private problem: string | null = null;
  /** Asked while a run was busy: look once more after it, the new photo may have come too late for that run. */
  private more = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly drive: Drive,
    private readonly reader: Reader,
    private readonly ledger: LedgerService,
  ) {}

  /** Off without a key, or with a limit of 0. */
  get on(): boolean {
    return this.reader.configured && this.limitUsd > 0;
  }

  get limitUsd(): number {
    const text = process.env.PHOTO_READ_LIMIT_USD?.trim();
    if (!text) return DEFAULT_LIMIT_USD;
    const n = Number(text);
    return Number.isFinite(n) && n > 0 ? n : 0; // a typing mistake must not mean "no limit"
  }

  /** Starts in the background; asking again while it runs makes it look once more at the end. */
  start(): Promise<void> {
    if (!this.on) return Promise.resolve();
    if (this.running) {
      this.more = true;
      return this.running;
    }
    this.running = this.runAll()
      .catch((e: unknown) => {
        this.problem = e instanceof ReaderStop ? e.message : 'Đọc ảnh bị lỗi, sẽ thử lại ở lần quét sau.';
        this.log.error((e as Error).message);
      })
      .finally(() => (this.running = null));
    return this.running;
  }

  async status() {
    if (!this.on) return { on: false as const };
    const [photos, spentUsd, lines] = await Promise.all([this.photos(), this.spentUsd(), this.prisma.ledgerLine.groupBy({ by: ['status'], where: { page: { photoId: { not: null } } }, _count: true })]);
    const count = (s: string) => lines.find((l) => l.status === s)?._count ?? 0;
    return {
      on: true as const,
      running: this.running !== null,
      problem: this.problem,
      photos: photos.length,
      read: photos.filter((p) => p.kind && p.missing === 0).length,
      failed: photos.filter((p) => p.missing > 0 && p.gaveUp).length,
      /** Looked at, but not surely one of the two papers: a person says which. */
      unsure: photos.filter((p) => !p.kind && p.missing === 0).map((p) => ({ id: p.id, branch: p.branch.code, filename: p.filename, uploadedAt: p.uploadedAt })),
      confirmed: count('confirmed'),
      draft: count('draft'),
      spentUsd,
      limitUsd: this.limitUsd,
    };
  }

  /** Counted from the tokens of every reading of this Vietnam month. */
  private async spentUsd(): Promise<number> {
    const since = new Date(`${vnDay(Date.now()).slice(0, 7)}-01T00:00:00+07:00`);
    const used = await this.prisma.photoRead.groupBy({ by: ['model'], where: { readAt: { gte: since } }, _sum: { tokensIn: true, tokensOut: true } });
    return used.reduce((t, u) => t + costUsd(u.model, u._sum.tokensIn ?? 0, u._sum.tokensOut ?? 0), 0);
  }

  private async runAll(): Promise<void> {
    do {
      this.more = false;
      await this.run();
    } while (this.more);
  }

  private async photos() {
    const rows = await this.prisma.photo.findMany({
      where: { skipped: false },
      orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, branchId: true, kind: true, driveId: true, mimeType: true, filename: true, uploadedAt: true, branch: { select: { code: true } }, reads: { select: { kind: true, error: true } }, page: { select: { id: true } }, bill: { select: { id: true } } },
    });
    return rows.map(({ reads, page, bill, ...p }) => {
      // Without a kind yet: the sorting answers. With one: only the readings as that kind, so a changed photo is read again.
      const mine = reads.filter((r) => r.kind === p.kind);
      const good = mine.filter((r) => r.error === null).length;
      const needed = p.kind ? NEEDED[p.kind] : 1;
      return { ...p, good, missing: Math.max(0, needed - good), gaveUp: mine.length - good >= MAX_FAILURES, saved: Boolean(page ?? bill) };
    });
  }

  private async run(): Promise<void> {
    this.problem = null;
    let stop: unknown = null;
    let lost = 0;
    const each = async (kinds: 'unsorted' | 'sorted') => {
      const jobs = (await this.photos()).filter((p) => (p.kind === null) === (kinds === 'unsorted') && p.missing > 0 && !p.gaveUp).flatMap((p) => Array<typeof p>(p.missing).fill(p));
      const worker = async () => {
        for (let p = jobs.shift(); p && !stop; p = jobs.shift()) {
          try {
            if ((await this.spentUsd()) >= this.limitUsd) throw new ReaderStop(`Đã chạm mức trần ${this.limitUsd} USD của tháng này.`);
            await this.lookAt(p);
          } catch (e) {
            const again = e instanceof ReaderAgain || e instanceof DriveError;
            if (!again) stop ??= e;
            else if (++lost >= MAX_LOST) stop ??= new ReaderStop(e.message);
          }
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
    };
    await each('unsorted');
    if (!stop) await each('sorted');

    // Also after a stop: what was read is paid for, so it is used. A page whose second reading keeps failing goes on with one.
    const photos = await this.photos();
    const ready = new Set(photos.filter((p) => p.kind && (p.missing === 0 || (p.good > 0 && p.gaveUp))).map((p) => p.id));
    for (const branchId of new Set(photos.filter((p) => ready.has(p.id) && !p.saved).map((p) => p.branchId))) {
      // One branch must not hold up the others; its readings are kept and tried again next time.
      await this.ledger.process(branchId, ready).catch((e: unknown) => (stop ??= e));
    }
    if (stop) throw stop;
  }

  /** One call: which paper is it, or what is written on it. The answer is kept either way, because it is paid for. */
  private async lookAt(p: { id: number; kind: PhotoKind | null; driveId: string; mimeType: string }): Promise<void> {
    const image = await this.drive.download(p.driveId);
    const r = !image
      ? { payload: null, error: 'Ảnh không còn trên Drive.', tokensIn: 0, tokensOut: 0 }
      : p.kind
        ? await this.reader.read(p.kind, p.mimeType, image)
        : await this.reader.sort(p.mimeType, image);
    await this.prisma.photoRead.create({ data: { photoId: p.id, kind: p.kind, model: p.kind ? MODEL : SORT_MODEL, payload: r.payload ?? undefined, error: r.error, tokensIn: r.tokensIn, tokensOut: r.tokensOut } });
    const kind = p.kind ? null : sortedKind(r.payload);
    // Only if nobody has said it in the meantime.
    if (kind) await this.prisma.photo.updateMany({ where: { id: p.id, kind: null, skipped: false }, data: { kind } });
  }
}
