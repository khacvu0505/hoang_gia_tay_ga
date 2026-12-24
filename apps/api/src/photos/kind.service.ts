// A person says which paper a photo shows: the app was not sure, or it was sorted wrong. Nothing a person has settled is thrown away here.
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PhotoKind } from '../generated/prisma/client.js';
import { AUTO } from './ledger.service.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Body { kind: "so_thu" | "hoa_don" | "skip" }. null = neither paper. */
export function parsePhotoKind(body: unknown): PhotoKind | null {
  const kind = (body as { kind?: unknown } | null | undefined)?.kind;
  if (kind === 'so_thu' || kind === 'hoa_don') return kind;
  if (kind === 'skip') return null;
  throw new BadRequestException('Hãy chọn Sổ thu, Hóa đơn hoặc Bỏ qua.');
}

@Injectable()
export class KindService {
  constructor(private readonly prisma: PrismaService) {}

  /** What the app saved from the photo as the other paper goes; the readings stay, because they were paid for. */
  async set(photoId: number, kind: PhotoKind | null) {
    const photo = await this.prisma.photo.findUnique({ where: { id: photoId }, select: { branchId: true } });
    if (!photo) throw new NotFoundException('Không có ảnh này.');
    await this.prisma.$transaction(
      async (tx) => {
        await lockFor(tx, `photos.branch.${photo.branchId}`); // the same lock as reading and approving
        const p = await tx.photo.findUniqueOrThrow({
          where: { id: photoId },
          include: {
            page: { include: { lines: { select: { id: true, customerId: true, vehicleId: true, _count: { select: { reviews: { where: { action: { not: AUTO } } } } } } } } },
            bill: { include: { _count: { select: { reviews: { where: { action: { not: AUTO } } } } } } },
          },
        });
        if (kind !== null && p.kind === kind && !p.skipped) return;
        if (p.page?.lines.some((l) => l._count.reviews > 0)) throw new ConflictException('Trang này đã có dòng được duyệt hoặc sửa, không đổi loại được nữa.');
        if (p.bill && (p.bill.status === 'confirmed' || p.bill._count.reviews > 0)) throw new ConflictException('Hóa đơn này đã được ghép hoặc xử lý, không đổi loại được nữa.');
        if (p.page) {
          const { id, lines } = p.page;
          await tx.repairBill.updateMany({ where: { lineId: { in: lines.map((l) => l.id) } }, data: { lineId: null, status: 'draft', reasons: ['not_in_ledger'] } });
          await tx.ledgerPage.delete({ where: { id } });
          // Customers and bikes that only this page had made go too, as when a line is reopened.
          const ids = (key: 'customerId' | 'vehicleId') => lines.map((l) => l[key]).filter((x) => x !== null);
          await tx.vehicle.deleteMany({ where: { id: { in: ids('vehicleId') }, byHand: false, lines: { none: {} } } });
          await tx.customer.deleteMany({ where: { id: { in: ids('customerId') }, byHand: false, lines: { none: {} }, vehicles: { none: { byHand: true } } } });
        }
        if (p.bill) await tx.repairBill.delete({ where: { id: p.bill.id } });
        await tx.photo.update({ where: { id: photoId }, data: kind === null ? { skipped: true } : { kind, skipped: false } });
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
    return { id: photoId };
  }
}
