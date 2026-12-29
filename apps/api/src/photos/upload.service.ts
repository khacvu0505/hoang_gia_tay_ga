// Photos uploaded by hand, for when Google Drive does not work. After this they go the same way as the ones from Drive.
import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { pictureType } from './picture.js';
import { progress, ReadingService } from './reading.service.js';
import { isSame, UNSURE } from './review.service.js';

const LIST_DAYS = 7;
export type UploadState = 'waiting' | 'page' | 'bill' | 'unsure' | 'failed';

@Injectable()
export class PhotoUploadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reading: ReadingService,
  ) {}

  /** `added: false` = this picture was read before, nothing to do. `userId` null = nobody was logged in: it came by Telegram, at `at`. */
  async add(branchId: number, filename: string, bytes: Buffer, userId: number | null, at = new Date()): Promise<{ id: number; added: boolean }> {
    const mimeType = pictureType(bytes);
    if (!mimeType) throw new BadRequestException('Chỉ nhận ảnh JPG, PNG hoặc WEBP.');
    if (!(await this.prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } }))) throw new NotFoundException('Không tìm thấy chi nhánh này.');
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const file = { data: Uint8Array.from(bytes), uploadedBy: userId };
    const known = await this.known(sha256);
    if (known) return this.again(known, branchId, file, at);
    try {
      const { id } = await this.prisma.photo.create({ data: { branchId, filename, mimeType, sha256, uploadedAt: at, file: { create: file } }, select: { id: true } });
      return { id, added: true };
    } catch (e) {
      // The same picture came in at the same moment, by hand or from Drive.
      const other = e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' ? await this.known(sha256) : null;
      if (!other) throw e;
      return this.again(other, branchId, file, at);
    }
  }

  private known(sha256: string) {
    return this.prisma.photo.findUnique({ where: { sha256 }, select: { id: true, branchId: true, skipped: true, page: { select: { id: true } }, bill: { select: { id: true } } } });
  }

  /** A picture we know. If nothing came of it so far (gone from Drive, not reachable, taken away by a person), it gets another chance with our own copy. */
  private async again(p: NonNullable<Awaited<ReturnType<PhotoUploadService['known']>>>, branchId: number, file: { data: Uint8Array<ArrayBuffer>; uploadedBy: number | null }, at: Date) {
    // Taken away = perhaps uploaded for the wrong branch: then it may move.
    if (p.branchId !== branchId && !p.skipped) throw new ConflictException('Ảnh này đã gửi cho chi nhánh khác.');
    if (p.page || p.bill) return { id: p.id, added: false };
    await this.prisma.$transaction([
      this.prisma.photoFile.upsert({ where: { photoId: p.id }, create: { photoId: p.id, ...file }, update: { ...file, uploadedAt: new Date() } }),
      // Three failures and a photo is given up. Those that never reached the AI say nothing about the picture; the paid ones stay for the monthly limit.
      this.prisma.photoRead.deleteMany({ where: { photoId: p.id, error: { not: null }, tokensIn: 0, tokensOut: 0 } }),
      this.prisma.photo.update({ where: { id: p.id }, data: { branchId, skipped: false, uploadedAt: at } }),
    ]);
    return { id: p.id, added: true };
  }

  /** The last days, newest first: the photos uploaded by hand, and those from Drive that nothing came of yet. Those a person has to sort stay until that is done. */
  async list(now = Date.now()) {
    const since = { gte: new Date(now - LIST_DAYS * 86_400_000) };
    const rows = await this.prisma.photo.findMany({
      where: { skipped: false, OR: [{ file: { uploadedAt: since } }, { uploadedAt: since, page: null, bill: null }, UNSURE] },
      orderBy: [{ uploadedAt: 'desc' }, { id: 'desc' }],
      take: 200,
      select: { id: true, kind: true, filename: true, uploadedAt: true, branch: { select: { code: true, name: true } }, page: { select: { id: true, date: true, lines: { select: { status: true, reasons: true } } } }, bill: { select: { serial: true } }, reads: { select: { kind: true, error: true }, orderBy: { id: 'asc' } } },
    });
    const { on, running, problem } = this.reading.state();
    return {
      reading: { on, running, problem },
      photos: rows.map(({ kind, reads, page, bill, ...p }) => {
        const { missing, gaveUp } = progress(kind, reads);
        const state: UploadState = page ? 'page' : bill ? 'bill' : missing > 0 ? (gaveUp ? 'failed' : 'waiting') : kind ? 'waiting' : 'unsure';
        return {
          ...p,
          state,
          pageId: page?.id ?? null,
          date: page?.date?.toISOString().slice(0, 10) ?? null,
          same: page ? isSame(page.lines) : false,
          serial: bill?.serial ?? null,
          why: state === 'failed' ? (reads.findLast((r) => r.error !== null)?.error ?? null) : null,
        };
      }),
    };
  }
}
