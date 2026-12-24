// Finds new photos in every branch's Drive folder and notes them down. Reading what is on them is a later step.
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, type PhotoKind } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { awayNow, history, HISTORY_DAYS, type Problem } from './scans.js';
import { Drive, DriveError, type DriveFile } from './drive.js';

/** Every run looks this far back, so a late photo or a night without the app is not lost. */
const LOOK_BACK_DAYS = 7;
/** Photos lie together in the branch's folder and are sorted later. Whoever likes to sort them may still use these two subfolders. */
const KINDS: { kind: PhotoKind; key: string }[] = [
  { kind: 'so_thu', key: 'sothu' },
  { kind: 'hoa_don', key: 'hoadon' },
];

/** A folder link copied from the browser, or the bare id. null = take the folder away. */
export function parseFolder(body: unknown): string | null {
  const link = (body as { link?: unknown } | null | undefined)?.link;
  if (link === null) return null;
  const text = typeof link === 'string' ? link.trim() : '';
  const id = /^https:\/\/drive\.google\.com\/\S*\/folders\/([\w-]{10,100})(?:[/?#]|$)/.exec(text)?.[1] ?? /^[\w-]{20,100}$/.exec(text)?.[0];
  if (!id) throw new BadRequestException('Đây không phải link thư mục Google Drive.');
  return id;
}

export type ScanResult = { folders: number; added: number; problems: Problem[] };
const RETRY_PLANNED = 2 * 60_000;
const RETRY_BUTTON = 5_000; // someone is waiting for the answer

/** "Sổ thu", "so_thu", "SO THU" are all "sothu", because people type folder names in their own way. */
export const folderKey = (name: string) =>
  name.normalize('NFD').toLowerCase().replaceAll('đ', 'd').replace(/[^a-z]/g, '');

const kindOf = (d: DriveFile) => KINDS.find((k) => k.key === folderKey(d.name))?.kind;

@Injectable()
export class PhotosService {
  private readonly log = new Logger('Photos');
  constructor(
    private readonly prisma: PrismaService,
    private readonly drive: Drive,
  ) {}

  private running: Promise<ScanResult & { id: number }> | null = null;
  private wake: (() => void) | null = null;
  /** Before the second try. Replaced in tests. */
  pause = (ms: number) =>
    new Promise<void>((done) => {
      const timer = setTimeout(done, ms).unref();
      this.wake = () => (clearTimeout(timer), done());
    });

  /** For the warning on Tổng quan and Duyệt sổ thu: photos that do not come in by themselves. Does not ask Drive. */
  async health() {
    return awayNow(await this.prisma.photoScan.findMany({ orderBy: { startedAt: 'desc' }, take: 60 }));
  }

  /** Did anyone, the clock or a person, look for photos since then? */
  async ranSince(at: Date): Promise<boolean> {
    return (await this.prisma.photoScan.count({ where: { startedAt: { gte: at } } })) > 0;
  }

  private async history(now = Date.now()) {
    const [rows, first] = await Promise.all([
      this.prisma.photoScan.findMany({ where: { startedAt: { gte: new Date(now - HISTORY_DAYS * 86_400_000) } }, orderBy: { startedAt: 'desc' }, take: 200 }),
      this.prisma.photoScan.findFirst({ orderBy: { startedAt: 'asc' }, select: { startedAt: true } }),
    ]);
    return history(rows, first?.startedAt ?? null, now);
  }

  /** Reading goes on after the scan; why it stopped belongs to the same line of the history. */
  async noteReading(scanId: number, problem: string | null): Promise<void> {
    if (problem) await this.prisma.photoScan.update({ where: { id: scanId }, data: { readProblem: problem } }).catch((e: Error) => this.log.error(e.message));
  }

  async overview() {
    const branches = await this.prisma.branch.findMany({
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true, photoFolder: true, _count: { select: { photos: true } }, photos: { select: { uploadedAt: true }, orderBy: { uploadedAt: 'desc' }, take: 1 } },
    });
    let account: string | null = null;
    let problem: string | null = null;
    try {
      account = await this.drive.account();
    } catch (e) {
      problem = (e as Error).message;
    }
    return {
      configured: this.drive.configured,
      account,
      problem,
      scans: await this.history(),
      branches: branches.map((b) => ({ id: b.id, code: b.code, name: b.name, folderId: b.photoFolder?.driveId ?? null, photos: b._count.photos, lastAt: b.photos[0]?.uploadedAt ?? null })),
    };
  }

  /** Looks into the folder first, so a wrong or unshared one is refused at once and not found out at 00:30. */
  async setFolder(branchId: number, driveId: string | null) {
    if (!(await this.prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } }))) throw new NotFoundException('Không tìm thấy chi nhánh này.');
    if (driveId === null) {
      await this.prisma.photoFolder.deleteMany({ where: { branchId } });
      return { branchId };
    }
    try {
      // Another folder inside usually means the link is one level too high: all branches in one, and every photo would go to this one.
      const other = (await this.drive.folders(driveId)).find((d) => !kindOf(d));
      if (other) throw new DriveError(`Bên trong còn thư mục "${other.name}". Hãy dán link thư mục của riêng chi nhánh, trong đó chỉ có ảnh.`);
    } catch (e) {
      if (e instanceof DriveError) throw new BadRequestException(e.message);
      throw e;
    }
    try {
      await this.prisma.photoFolder.upsert({ where: { branchId }, create: { branchId, driveId }, update: { driveId } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Thư mục này đang dùng cho chi nhánh khác.');
      throw e;
    }
    return { branchId };
  }

  /** `plan`: the planned time it runs for, null = the button. Both at the same moment get the one run; the button also ends the wait before its second try. */
  run(plan: string | null = null): Promise<ScanResult & { id: number }> {
    if (this.running && plan === null) this.wake?.();
    this.running ??= this.scanAndNote(plan).finally(() => (this.running = null));
    return this.running;
  }

  private async scanAndNote(plan: string | null) {
    const startedAt = new Date();
    let result = await this.scan(startedAt);
    const away = result.problems.flatMap((p) => p.away ?? []);
    if (away.length) {
      // Often it is only a moment without network. Once more, only for the branches that failed; then a person sees why.
      await this.pause(plan ? RETRY_PLANNED : RETRY_BUTTON);
      const again = await this.scan(new Date(), away);
      result = { folders: result.folders, added: result.added + again.added, problems: [...result.problems.filter((p) => p.away === undefined), ...again.problems] };
    }
    const { id } = await this.prisma.photoScan.create({ data: { plan, startedAt, tries: away.length ? 2 : 1, ...result }, select: { id: true } });
    return { id, ...result };
  }

  /** One branch, for a person who waits for it. Not in the history: that says whether the planned scans of all branches ran. */
  async scanBranch(branchId: number): Promise<ScanResult> {
    const first = await this.scan(new Date(), [branchId]);
    if (!first.folders) throw new NotFoundException('Chi nhánh này chưa có thư mục ảnh.');
    if (!first.problems.some((p) => p.away !== undefined)) return first;
    await new Promise<void>((done) => void setTimeout(done, this.retryBranchMs).unref());
    return this.scan(new Date(), [branchId]);
  }
  /** Replaced in tests. */
  retryBranchMs = RETRY_BUTTON;

  /** Safe to run again at any time: a photo already noted is skipped. One branch failing does not stop the others. */
  async scan(now = new Date(), only?: number[]): Promise<ScanResult> {
    const result: ScanResult = { folders: 0, added: 0, problems: [] };
    const since = new Date(now.getTime() - LOOK_BACK_DAYS * 86_400_000);
    const folders = await this.prisma.photoFolder.findMany({ where: only && { branchId: { in: only } }, include: { branch: true }, orderBy: { branchId: 'asc' } });
    result.folders = folders.length;
    for (const f of folders) {
      const note = (file: string | null, why: string) => void result.problems.push({ branch: f.branch.code, file, why });
      try {
        result.added += await this.save(f.branchId, null, await this.drive.filesSince(f.driveId, since), note);
        for (const d of await this.drive.folders(f.driveId)) {
          const kind = kindOf(d);
          if (kind) result.added += await this.save(f.branchId, kind, await this.drive.filesSince(d.id, since), note);
          else note(null, `Ảnh trong thư mục "${d.name}" không được đọc. Hãy để ảnh ngay trong thư mục chi nhánh.`);
        }
      } catch (e) {
        if (!(e instanceof DriveError)) throw e;
        result.problems.push({ branch: f.branch.code, file: null, why: e.message, away: f.branchId });
      }
    }
    return result;
  }

  private async save(branchId: number, kind: PhotoKind | null, files: DriveFile[], note: (file: string, why: string) => void): Promise<number> {
    const photos = files.filter((x) => {
      const ok = x.mimeType.startsWith('image/') && x.sha256Checksum;
      if (!ok) note(x.name, 'Không phải ảnh.');
      return ok;
    });
    if (!photos.length) return 0;
    const known = await this.prisma.photo.findMany({
      where: { OR: [{ driveId: { in: photos.map((x) => x.id) } }, { sha256: { in: photos.map((x) => x.sha256Checksum!) } }] },
      select: { driveId: true, sha256: true, branchId: true, branch: { select: { code: true } } },
    });
    const ids = new Set(known.map((k) => k.driveId));
    /** Each picture we have, and the other branch that sent it (null = this one). */
    const pictures = new Map(known.map((k) => [k.sha256, k.branchId === branchId ? null : k.branch.code]));
    // Uploaded by hand while Drive did not work: fine that it comes now, nobody has to look at it.
    const byHand = new Set(known.filter((k) => k.driveId === null).map((k) => k.sha256));
    // Oldest first: of two equal pictures the first one sent is kept.
    const fresh = photos
      .sort((a, b) => a.createdTime.localeCompare(b.createdTime))
      .filter((x) => {
        if (ids.has(x.id) || byHand.has(x.sha256Checksum!)) return false;
        if (pictures.has(x.sha256Checksum!)) {
          const other = pictures.get(x.sha256Checksum!);
          note(x.name, other ? `Trùng với ảnh đã gửi ở ${other}.` : 'Trùng với ảnh chi nhánh này đã gửi.');
          return false;
        }
        pictures.set(x.sha256Checksum!, null);
        return true;
      });
    if (!fresh.length) return 0;
    // skipDuplicates: another run may have noted the same photo a moment ago.
    const { count } = await this.prisma.photo.createMany({
      data: fresh.map((x) => ({ branchId, kind, driveId: x.id, filename: x.name, mimeType: x.mimeType, sha256: x.sha256Checksum!, uploadedAt: new Date(x.createdTime) })),
      skipDuplicates: true,
    });
    return count;
  }
}
