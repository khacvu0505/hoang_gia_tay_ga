// Finds new photos in every branch's Drive folder and notes them down. Reading what is on them is a later step.
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PhotoKind } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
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

export type ScanResult = { added: number; problems: { branch: string; file: string | null; why: string }[] };

/** "Sổ thu", "so_thu", "SO THU" are all "sothu", because people type folder names in their own way. */
export const folderKey = (name: string) =>
  name.normalize('NFD').toLowerCase().replaceAll('đ', 'd').replace(/[^a-z]/g, '');

const kindOf = (d: DriveFile) => KINDS.find((k) => k.key === folderKey(d.name))?.kind;

@Injectable()
export class PhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly drive: Drive,
  ) {}

  private running: Promise<ScanResult> | null = null;
  /** Kept in memory only: after a restart the page shows it again from the next run. */
  private last: (ScanResult & { at: Date }) | null = null;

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
      last: this.last,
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

  /** The button and the clock may ask at the same moment: both get the one run. */
  run(): Promise<ScanResult> {
    this.running ??= this.scan()
      .then((r) => ((this.last = { ...r, at: new Date() }), r))
      .finally(() => (this.running = null));
    return this.running;
  }

  /** Safe to run again at any time: a photo already noted is skipped. One branch failing does not stop the others. */
  async scan(now = new Date()): Promise<ScanResult> {
    const result: ScanResult = { added: 0, problems: [] };
    const since = new Date(now.getTime() - LOOK_BACK_DAYS * 86_400_000);
    const folders = await this.prisma.photoFolder.findMany({ include: { branch: true }, orderBy: { branchId: 'asc' } });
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
        note(null, e.message);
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
      select: { driveId: true, sha256: true },
    });
    const ids = new Set(known.map((k) => k.driveId));
    const pictures = new Set(known.map((k) => k.sha256));
    // Oldest first: of two equal pictures the first one sent is kept.
    const fresh = photos
      .sort((a, b) => a.createdTime.localeCompare(b.createdTime))
      .filter((x) => {
        if (ids.has(x.id)) return false;
        if (pictures.has(x.sha256Checksum!)) {
          note(x.name, 'Ảnh này đã gửi rồi.');
          return false;
        }
        pictures.add(x.sha256Checksum!);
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
