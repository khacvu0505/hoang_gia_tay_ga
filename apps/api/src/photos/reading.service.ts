// Reads the photos from Telegram or uploaded by hand (old ones are still on Drive), within a monthly limit, then hands them to the ledger.
import { Injectable, Logger, Optional } from '@nestjs/common';
import { LogService } from '../log/log.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { vnDay } from '../reports/schedule.js';
import { type BillReading, doubtful, type PageReading } from './check.js';
import { Drive, DriveError } from './drive.js';
import { LedgerService, WINDOW_DAYS } from './ledger.service.js';
import type { PhotoKind } from '../generated/prisma/client.js';
import { pictureOf } from './picture.js';
import { costUsd, MODEL, onlyGuessed, Reader, ReaderAgain, ReaderBusy, ReaderStop, SORT_MODEL, sortedKind } from './reader.js';

const AT_ONCE = 4;
/** After this many failures a photo waits for a person. */
const MAX_FAILURES = 3;
/** So many calls lost in one run means the other side is down: stop asking. */
const MAX_LOST = 5;
/** What was lost is asked once more after this long; then it waits for the next scan, and the page says why. */
const RETRY_MS = 30_000;
const DEFAULT_LIMIT_USD = 10;
/** A sổ thu page is read twice: most of its lines have no hóa đơn to compare with. */
const NEEDED = { so_thu: 2, hoa_don: 1 } as const;

/** How far one photo is. Without a kind yet: the sorting answers. With one: only the readings as that kind, so a changed photo is read again. `once`: one reading more than usual. */
export function progress(kind: PhotoKind | null, reads: { kind: PhotoKind | null; error: string | null }[], once = false) {
  const mine = reads.filter((r) => r.kind === kind);
  const good = mine.filter((r) => r.error === null).length;
  return { good, missing: Math.max(0, (kind ? NEEDED[kind] : 1) + Number(once) - good), gaveUp: mine.length - good >= MAX_FAILURES };
}

/** Which branches to read for. */
type Scope = 'all' | ReadonlySet<number>;
const both = (a: Scope, b: Scope | null): Scope => (b === null ? a : a === 'all' || b === 'all' ? 'all' : new Set([...a, ...b]));

@Injectable()
export class ReadingService {
  private readonly log = new Logger('Reading');
  private running: Promise<void> | null = null;
  /** The run only says which paper each photo is: for the page that is not reading. */
  private sorting = false;
  private problem: string | null = null;
  /** Asked while a run was busy: look once more after it, the new photo may have come too late for that run. null = nobody asked. */
  private more: Scope | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly drive: Drive,
    private readonly reader: Reader,
    private readonly ledger: LedgerService,
    @Optional() private readonly logs?: LogService,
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

  /** Starts in the background, for one branch or for all; asking again while it runs makes it look once more at the end. */
  start(branchId?: number): Promise<void> {
    if (!this.on) return Promise.resolve();
    const scope: Scope = branchId === undefined ? 'all' : new Set([branchId]);
    if (this.running) {
      this.more = both(scope, this.more);
      this.sorting = false; // the reading follows at once
      return this.running;
    }
    return this.begin(scope, false);
  }

  /** Only says which paper each new photo of a branch is, with the cheap model. What is written on it is read at the next `start`. */
  async sort(branchId: number): Promise<void> {
    if (!this.on) return;
    while (this.running) await this.running;
    return this.begin(new Set([branchId]), true);
  }

  private begin(scope: Scope, sortOnly: boolean): Promise<void> {
    this.sorting = sortOnly;
    this.running = this.runAll(scope, sortOnly)
      .catch((e: unknown) => {
        this.problem = e instanceof ReaderStop ? e.message : 'Đọc ảnh bị lỗi, sẽ thử lại ở lần đọc sau.';
        this.log.error((e as Error).message);
        this.logs?.problem('job', e, { route: 'Đọc ảnh' });
      })
      .finally(() => (this.running = null));
    return this.running;
  }

  /** Without asking the database. */
  state() {
    return { on: this.on, running: this.running !== null, problem: this.problem };
  }

  async status() {
    if (!this.on) return { on: false as const };
    const [photos, spentUsd, lines] = await Promise.all([this.photos(), this.spentUsd(), this.prisma.ledgerLine.groupBy({ by: ['status'], where: { page: { photoId: { not: null } } }, _count: true })]);
    const count = (s: string) => lines.find((l) => l.status === s)?._count ?? 0;
    const waiting = photos.filter((p) => p.missing > 0 && !p.gaveUp);
    const waitingBy: Record<number, number> = {};
    for (const p of waiting) waitingBy[p.branchId] = (waitingBy[p.branchId] ?? 0) + 1;
    return {
      on: true as const,
      running: this.running !== null && !this.sorting,
      problem: this.problem,
      photos: photos.length,
      read: photos.filter((p) => p.kind && p.missing === 0).length,
      waiting: waiting.length,
      /** The same by branch id. */
      waitingBy,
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

  private async runAll(first: Scope, sortOnly: boolean): Promise<void> {
    let scope = first;
    let retried = false;
    for (;;) {
      this.more = null;
      const lost = await this.run(scope, sortOnly);
      if (lost && !retried) {
        retried = true;
        await this.pause(RETRY_MS);
        if (this.more) sortOnly = false; // somebody asked for a full reading meanwhile
        scope = both(scope, this.more);
      } else if (this.more) {
        sortOnly = false;
        scope = lost ? both(scope, this.more) : this.more;
      } else {
        if (lost) throw new ReaderStop(lost);
        return;
      }
    }
  }
  /** Replaced in tests. */
  pause = (ms: number) => new Promise<void>((done) => void setTimeout(done, ms).unref());

  /** A photo whose page a person typed has nothing missing: it is not read any more. */
  private async photos() {
    const again = await this.doubted();
    const rows = await this.prisma.photo.findMany({
      where: { skipped: false },
      orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, branchId: true, kind: true, driveId: true, mimeType: true, filename: true, uploadedAt: true, branch: { select: { code: true } }, reads: { select: { kind: true, error: true } }, file: { select: { photoId: true } }, page: { select: { byHand: true } }, bill: { select: { id: true } } },
    });
    return rows.map(({ reads, page, bill, file, ...p }) => ({ ...p, ...progress(p.kind, reads, again.has(p.id)), ...(page?.byHand && { missing: 0, gaveUp: false }), saved: Boolean(page ?? bill), onDrive: !file }));
  }

  /** Photos a person was asked about, looked at again with today's rule and the answer that is there already: no new call, and nobody has to click. Not those read as a sổ thu and found empty. */
  private async sortAgain(): Promise<void> {
    const reads = await this.prisma.photoRead.findMany({ where: { kind: null, error: null, photo: { skipped: false, kind: null, reads: { none: { kind: 'so_thu' } } } }, orderBy: { id: 'asc' }, select: { photoId: true, payload: true } });
    for (const r of reads) {
      const kind = sortedKind(r.payload as object | null);
      if (kind) await this.prisma.photo.updateMany({ where: { id: r.photoId, kind: null, skipped: false }, data: { kind } });
    }
  }

  /** Branches with lines that still wait: compared again with today's rules, from what was read already. A new rule would not reach them otherwise. */
  private async waiting(): Promise<number[]> {
    const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
    const pages = await this.prisma.ledgerPage.findMany({ where: { byHand: false, photo: { skipped: false, uploadedAt: { gte: since } }, lines: { some: { status: 'draft' } } }, distinct: ['branchId'], select: { branchId: true } });
    return pages.map((p) => p.branchId);
  }

  /** New hóa đơn whose day cannot be right: read once more, because a wrong day hides them from their month. What is saved already is not read again. */
  private async doubted(): Promise<Set<number>> {
    const reads = await this.prisma.photoRead.findMany({
      where: { kind: 'hoa_don', error: null, photo: { skipped: false, kind: 'hoa_don', bill: null } },
      orderBy: { id: 'asc' },
      select: { photoId: true, payload: true, photo: { select: { uploadedAt: true } } },
    });
    const first = new Map(reads.toReversed().map((r) => [r.photoId, r]));
    return new Set([...first.values()].filter((r) => doubtful((r.payload as BillReading).date, r.photo.uploadedAt)).map((r) => r.photoId));
  }

  /** Answers with why some photos were not read although nothing is wrong with them: worth another try. null = all done. */
  private async run(scope: Scope, sortOnly: boolean): Promise<string | null> {
    this.problem = null;
    const wanted = (branchId: number) => scope === 'all' || scope.has(branchId);
    let stop: unknown = null;
    let lost = 0;
    let why: string | null = null;
    /** Drive is away: only its photos wait. The ones uploaded by hand are there for just that moment. */
    let driveLost = 0;
    let driveAway = false;
    const each = async (kinds: 'unsorted' | 'sorted' | 'doubted') => {
      const jobs = (await this.photos()).filter((p) => wanted(p.branchId) && (p.kind === null) === (kinds === 'unsorted') && p.missing > 0 && !p.gaveUp && (kinds !== 'doubted' || (p.kind === 'hoa_don' && p.good > 0))).flatMap((p) => Array<typeof p>(p.missing).fill(p));
      const worker = async () => {
        for (let p = jobs.shift(); p && !stop; p = jobs.shift()) {
          if (driveAway && p.onDrive) continue;
          try {
            if ((await this.spentUsd()) >= this.limitUsd) throw new ReaderStop(`Đã chạm mức trần ${this.limitUsd} USD của tháng này.`);
            await this.lookAt(p);
          } catch (e) {
            if (e instanceof DriveError) {
              why ??= e.message;
              if (++driveLost >= MAX_LOST) driveAway = true;
            } else if (!(e instanceof ReaderAgain)) stop ??= e;
            else {
              why ??= e.message;
              if (++lost >= MAX_LOST) stop ??= new ReaderBusy(e.message);
            }
          }
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
    };
    await this.sortAgain();
    await each('unsorted');
    if (!stop && !sortOnly) await each('sorted');
    if (!stop && !sortOnly) await each('doubted');

    // Also after a stop: what was read is paid for, so it is used. A page whose second reading keeps failing goes on with one.
    const photos = sortOnly ? [] : await this.photos();
    const ready = new Set(photos.filter((p) => p.kind && (p.missing === 0 || (p.good > 0 && p.gaveUp))).map((p) => p.id));
    const fresh = photos.filter((p) => ready.has(p.id) && !p.saved).map((p) => p.branchId);
    for (const branchId of new Set([...fresh, ...(sortOnly ? [] : await this.waiting())].filter(wanted))) {
      // One branch must not hold up the others; its readings are kept and tried again next time.
      await this.ledger.process(branchId, ready).catch((e: unknown) => (stop ??= e));
    }
    if (stop instanceof ReaderBusy) return stop.message;
    if (stop) throw stop;
    return why;
  }

  /** One call: which paper is it, or what is written on it. The answer is kept either way, because it is paid for. */
  private async lookAt(p: { id: number; good: number; kind: PhotoKind | null; driveId: string | null; mimeType: string }): Promise<void> {
    const image = await pictureOf(this.prisma, this.drive, p);
    const r = !image
      ? { payload: null, error: 'Ảnh không còn trên Drive.', tokensIn: 0, tokensOut: 0 }
      : p.kind
        ? await this.reader.read(p.kind, p.mimeType, image)
        : await this.reader.sort(p.mimeType, image);
    await this.prisma.photoRead.create({ data: { photoId: p.id, kind: p.kind, model: p.kind ? MODEL : SORT_MODEL, payload: r.payload ?? undefined, error: r.error, tokensIn: r.tokensIn, tokensOut: r.tokensOut } });
    const kind = p.kind ? null : sortedKind(r.payload);
    // Only if nobody has said it in the meantime.
    if (kind) await this.prisma.photo.updateMany({ where: { id: p.id, kind: null, skipped: false }, data: { kind } });
    // A guess, and no line on it: perhaps not a sổ thu at all, so a person says. Only at the first reading: what a person said after that stays.
    if (p.kind === 'so_thu' && p.good === 0 && r.payload && !(r.payload as PageReading).lines.length) {
      const sort = await this.prisma.photoRead.findFirst({ where: { photoId: p.id, kind: null, error: null }, orderBy: { id: 'desc' }, select: { payload: true } });
      if (onlyGuessed((sort?.payload ?? null) as object | null)) await this.prisma.photo.updateMany({ where: { id: p.id, kind: 'so_thu', skipped: false, page: null }, data: { kind: null } });
    }
  }
}
