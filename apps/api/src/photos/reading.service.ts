// Reads the photos found on Drive, within a monthly limit, then hands them to the ledger. Runs after every scan.
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { vnDay } from '../reports/schedule.js';
import { Drive, DriveError } from './drive.js';
import { LedgerService } from './ledger.service.js';
import { costUsd, MODEL, Reader, ReaderAgain, ReaderStop, type Reading } from './reader.js';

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

  /** Starts in the background; asking again while it runs does nothing. */
  start(): Promise<void> {
    if (!this.on) return Promise.resolve();
    this.running ??= this.run()
      .catch((e: unknown) => {
        this.problem = e instanceof ReaderStop ? e.message : 'Đọc ảnh bị lỗi, sẽ thử lại ở lần quét sau.';
        this.log.error((e as Error).message);
      })
      .finally(() => (this.running = null));
    return this.running;
  }

  async status() {
    if (!this.on) return { on: false as const };
    const [photos, spentUsd, lines] = await Promise.all([this.photos(), this.spentUsd(), this.prisma.ledgerLine.groupBy({ by: ['status'], _count: true })]);
    const count = (s: string) => lines.find((l) => l.status === s)?._count ?? 0;
    return {
      on: true as const,
      running: this.running !== null,
      problem: this.problem,
      photos: photos.length,
      read: photos.filter((p) => p.missing === 0).length,
      failed: photos.filter((p) => p.missing > 0 && p.gaveUp).length,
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

  private async photos() {
    const rows = await this.prisma.photo.findMany({
      orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, branchId: true, kind: true, driveId: true, mimeType: true, reads: { select: { error: true } }, page: { select: { id: true } }, bill: { select: { id: true } } },
    });
    return rows.map(({ reads, page, bill, ...p }) => {
      const good = reads.filter((r) => r.error === null).length;
      return { ...p, good, missing: Math.max(0, NEEDED[p.kind] - good), gaveUp: reads.length - good >= MAX_FAILURES, saved: Boolean(page ?? bill) };
    });
  }

  private async run(): Promise<void> {
    this.problem = null;
    const jobs = (await this.photos()).filter((p) => p.missing > 0 && !p.gaveUp).flatMap((p) => Array<typeof p>(p.missing).fill(p));
    let stop: unknown = null;
    let lost = 0;
    const worker = async () => {
      for (let p = jobs.shift(); p && !stop; p = jobs.shift()) {
        try {
          if ((await this.spentUsd()) >= this.limitUsd) throw new ReaderStop(`Đã chạm mức trần ${this.limitUsd} USD của tháng này.`);
          const r = await this.readOne(p);
          await this.prisma.photoRead.create({ data: { photoId: p.id, model: MODEL, payload: r.payload ?? undefined, error: r.error, tokensIn: r.tokensIn, tokensOut: r.tokensOut } });
        } catch (e) {
          const again = e instanceof ReaderAgain || e instanceof DriveError;
          if (!again) stop ??= e;
          else if (++lost >= MAX_LOST) stop ??= new ReaderStop(e.message);
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));

    // Also after a stop: what was read is paid for, so it is used. A page whose second reading keeps failing goes on with one.
    const photos = await this.photos();
    const ready = new Set(photos.filter((p) => p.missing === 0 || (p.good > 0 && p.gaveUp)).map((p) => p.id));
    for (const branchId of new Set(photos.filter((p) => ready.has(p.id) && !p.saved).map((p) => p.branchId))) {
      // One branch must not hold up the others; its readings are kept and tried again next time.
      await this.ledger.process(branchId, ready).catch((e: unknown) => (stop ??= e));
    }
    if (stop) throw stop;
  }

  private async readOne(p: { kind: keyof typeof NEEDED; driveId: string; mimeType: string }): Promise<Reading> {
    const image = await this.drive.download(p.driveId);
    return image ? this.reader.read(p.kind, p.mimeType, image) : { payload: null, error: 'Ảnh không còn trên Drive.', tokensIn: 0, tokensOut: 0 };
  }
}
