import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const MAX_NAME = 60;
// A key is 32 random bytes, so a plain SHA-256 is enough: there is nothing to guess (unlike a password).
const hash = (key: string) => createHash('sha256').update(key).digest('hex');

export function parseKeyName(body: unknown): string {
  const v = (body as { name?: unknown } | null | undefined)?.name;
  const name = typeof v === 'string' ? v.trim() : '';
  if (!name) throw new BadRequestException('Đặt tên cho khoá, ví dụ: Máy chấm công CN01.');
  if (name.length > MAX_NAME) throw new BadRequestException(`Tên khoá dài tối đa ${MAX_NAME} ký tự.`);
  return name;
}

@Injectable()
export class KeysService {
  constructor(private readonly prisma: PrismaService) {}

  /** Never returns the hash. Working keys first, newest first. */
  list() {
    return this.prisma.apiKey.findMany({
      select: { id: true, name: true, lastChars: true, createdAt: true, lastUsedAt: true, revokedAt: true },
      orderBy: [{ revokedAt: { sort: 'asc', nulls: 'first' } }, { id: 'desc' }],
    });
  }

  /** The only moment the key itself is known. */
  async create(name: string) {
    const key = `hg_${randomBytes(32).toString('base64url')}`;
    const row = await this.prisma.apiKey.create({ data: { name, keyHash: hash(key), lastChars: key.slice(-4) }, select: { id: true } });
    return { id: row.id, name, key };
  }

  /** Stops working at once. The row stays, so the log still makes sense. */
  async revoke(id: number) {
    const res = await this.prisma.apiKey.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (res.count === 0) throw new NotFoundException('Khoá này không còn hoạt động.');
    return { id };
  }

  /** The name of the key's owner; 401 when missing, wrong or revoked. */
  async check(key: string | undefined): Promise<string> {
    const row = key ? await this.prisma.apiKey.findUnique({ where: { keyHash: hash(key) }, select: { id: true, name: true, revokedAt: true } }) : null;
    if (!row || row.revokedAt) throw new UnauthorizedException('X-API-Key is missing, wrong or switched off.');
    await this.prisma.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } });
    return row.name;
  }
}
