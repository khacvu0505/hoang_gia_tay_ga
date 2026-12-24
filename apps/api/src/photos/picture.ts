// Where the bytes of a photo are: with us when it was uploaded by hand, else on Google Drive.
import type { PrismaService } from '../prisma/prisma.service.js';
import type { Drive } from './drive.js';

/** null = it is no longer there. */
export async function pictureOf(prisma: PrismaService, drive: Drive, photo: { id: number; driveId: string | null }): Promise<Buffer | null> {
  const own = await prisma.photoFile.findUnique({ where: { photoId: photo.id }, select: { data: true } });
  if (own) return Buffer.from(own.data);
  return photo.driveId === null ? null : drive.download(photo.driveId);
}

/** Told by its first bytes, not by its name: only the kinds that can be read and shown. */
export function pictureType(b: Buffer): string | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
