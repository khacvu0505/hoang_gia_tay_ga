// Fake Prisma: no database.
import { createHash } from 'node:crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { KeysService, parseKeyName } from './keys.service.js';
import { MAX_PUSH_ROWS, parsePush } from './sources.controller.js';

describe('parsePush', () => {
  it('turns every value into text, like a file row, and keeps extra fields', () => {
    expect(parsePush({ rows: [{ staff_code: 12, punch_time: '2026-12-21 07:05', type: 'in', branch_code: null, device: 'A1' }] })).toEqual([
      { staff_code: '12', punch_time: '2026-12-21 07:05', type: 'in', branch_code: '', device: 'A1' },
    ]);
  });
  it.each([
    ['nothing', undefined],
    ['a bare list', [{}]],
    ['no rows', { rows: [] }],
    ['a row that is text', { rows: ['x'] }],
    ['a nested value', { rows: [{ staff_code: { a: 1 } }] }],
    ['too many rows', { rows: Array.from({ length: MAX_PUSH_ROWS + 1 }, () => ({})) }],
  ])('rejects %s', (_n, body) => expect(() => parsePush(body)).toThrow(BadRequestException));
});

describe('KeysService', () => {
  function fake() {
    const rows: { id: number; name: string; keyHash: string; lastChars: string; revokedAt: Date | null; lastUsedAt?: Date }[] = [];
    const apiKey = {
      create: async ({ data }: { data: { name: string; keyHash: string; lastChars: string } }) => (rows.push({ id: rows.length + 1, revokedAt: null, ...data }), { id: rows.length }),
      findUnique: async ({ where }: { where: { keyHash: string } }) => rows.find((r) => r.keyHash === where.keyHash) ?? null,
      update: async ({ where, data }: { where: { id: number }; data: object }) => Object.assign(rows[where.id - 1], data),
      updateMany: async ({ where, data }: { where: { id: number }; data: object }) => {
        const hit = rows.filter((r) => r.id === where.id && r.revokedAt === null);
        hit.forEach((r) => Object.assign(r, data));
        return { count: hit.length };
      },
    };
    return { keys: new KeysService({ apiKey } as unknown as PrismaService), rows };
  }

  it('stores only a hash; the key works until it is switched off', async () => {
    const { keys, rows } = fake();
    const made = await keys.create('Máy CN01');
    expect(made.key).toMatch(/^hg_[\w-]{43}$/);
    expect(JSON.stringify(rows)).not.toContain(made.key);
    expect(rows[0]).toMatchObject({ keyHash: createHash('sha256').update(made.key).digest('hex'), lastChars: made.key.slice(-4) });
    expect(await keys.check(made.key)).toBe('Máy CN01');
    expect(rows[0].lastUsedAt).toBeInstanceOf(Date);
    await keys.revoke(made.id);
    await expect(keys.check(made.key)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('missing or wrong key → 401; a key needs a name', async () => {
    const { keys } = fake();
    await expect(keys.check(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(keys.check('hg_x')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(() => parseKeyName({ name: ' ' })).toThrow(BadRequestException);
  });
});
