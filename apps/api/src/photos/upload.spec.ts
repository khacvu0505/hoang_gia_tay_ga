// Photos uploaded by hand, with a small fake database. Nothing leaves this machine.
import { createHash } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { Drive } from './drive.js';
import { pictureOf, pictureType } from './picture.js';
import type { ReadingService } from './reading.service.js';
import { PhotoUploadController } from './upload.controller.js';
import { PhotoUploadService } from './upload.service.js';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const jpg = (s: string) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(s)]);
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

function setup(photos: Row[] = [], raceWith?: Row) {
  const files: Row[] = [];
  const removed: Row[] = [];
  const db: Row = {
    $transaction: (all: Promise<unknown>[]) => Promise.all(all),
    branch: { findUnique: async ({ where }: Row) => (where.id < 10 ? { id: where.id } : null) },
    photo: {
      findUnique: async ({ where }: Row) => photos.find((p) => p.sha256 === where.sha256) ?? null,
      create: async ({ data: { file, ...data } }: Row) => {
        if (raceWith) {
          photos.push(raceWith);
          throw new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' });
        }
        const p = { id: 100 + photos.length, page: null, bill: null, skipped: false, kind: null, reads: [], branch: { code: 'CN01', name: 'A' }, ...data };
        photos.push(p);
        files.push({ photoId: p.id, ...file.create });
        return p;
      },
      update: async ({ where, data }: Row) => Object.assign(photos.find((p) => p.id === where.id)!, data),
      findMany: vi.fn(async () => photos.filter((p) => !p.skipped)),
    },
    photoFile: { upsert: async ({ create }: Row) => files.push(create), findUnique: async ({ where }: Row) => files.find((f) => f.photoId === where.photoId) ?? null },
    photoRead: { deleteMany: async ({ where }: Row) => removed.push(where) },
  };
  const reading = { state: () => ({ on: true, running: false, problem: 'Khóa sai' }), start: vi.fn(async () => {}), on: true };
  const service = new PhotoUploadService(db as unknown as PrismaService, reading as unknown as ReadingService);
  return { service, db, photos, files, removed, reading, controller: new PhotoUploadController(service, reading as unknown as ReadingService) };
}
const old = (bytes: Buffer, o: Row = {}): Row => ({ id: 5, branchId: 1, sha256: sha(bytes), skipped: false, page: null, bill: null, driveId: 'd5', ...o });

it('a new photo is kept with its picture, who sent it, and no kind: the app sorts it', async () => {
  const { service, photos, files } = setup();
  expect(await service.add(1, 'sổ.jpg', jpg('a'), 7)).toEqual({ id: 100, added: true });
  expect(photos[0]).toMatchObject({ branchId: 1, filename: 'sổ.jpg', mimeType: 'image/jpeg', sha256: sha(jpg('a')), kind: null });
  expect(photos[0].driveId).toBeUndefined();
  expect(files[0]).toMatchObject({ photoId: 100, uploadedBy: 7 });
  expect(Buffer.from(files[0].data)).toEqual(jpg('a'));
});

it('from Telegram: nobody was logged in, and it has the time it was sent', async () => {
  const { service, photos, files } = setup();
  const at = new Date('2026-12-29T18:05:00+07:00');
  await service.add(1, 'telegram-7.jpg', jpg('a'), null, at);
  expect([photos[0].uploadedAt, files[0].uploadedBy]).toEqual([at, null]);
});

it('only real pictures, told by what is in them', async () => {
  expect(pictureType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]))).toBe('image/png');
  expect(pictureType(Buffer.from('RIFF1234WEBPVP8 '))).toBe('image/webp');
  const { service, photos } = setup();
  for (const b of [Buffer.from(''), Buffer.from('<svg onload="x">'), Buffer.from('%PDF-1.7'), Buffer.from('....ftypheic')]) await expect(service.add(1, 'x.jpg', b, 7)).rejects.toThrow('Chỉ nhận ảnh');
  await expect(service.add(99, 'x.jpg', jpg('a'), 7)).rejects.toMatchObject({ status: 404 });
  expect(photos).toEqual([]);
});

it('the same picture again: nothing to do when it was read, another chance when it was not', async () => {
  for (const o of [{ page: { id: 1 } }, { bill: { id: 1 } }]) {
    const { service, files } = setup([old(jpg('a'), o)]);
    expect(await service.add(1, 'x.jpg', jpg('a'), 7)).toEqual({ id: 5, added: false });
    expect(files).toEqual([]);
  }
  const { service, photos, files, removed } = setup([old(jpg('a'))]);
  expect(await service.add(1, 'x.jpg', jpg('a'), 7)).toEqual({ id: 5, added: true });
  expect([photos.length, files.length]).toEqual([1, 1]);
  // Readings that were paid for stay: the monthly limit counts them.
  expect(removed).toEqual([{ photoId: 5, error: { not: null }, tokensIn: 0, tokensOut: 0 }]);
});

it('another branch has it: refused, unless it was taken away there', async () => {
  const { service, photos } = setup([old(jpg('a'), { branchId: 2 })]);
  await expect(service.add(1, 'x.jpg', jpg('a'), 7)).rejects.toMatchObject({ status: 409 });
  photos[0].skipped = true;
  await service.add(1, 'x.jpg', jpg('a'), 7);
  expect(photos[0]).toMatchObject({ branchId: 1, skipped: false });
});

it('the same picture at the same moment from Drive is one photo', async () => {
  const { service, photos } = setup([], old(jpg('a')));
  expect(await service.add(1, 'x.jpg', jpg('a'), 7)).toEqual({ id: 5, added: true });
  expect(photos).toHaveLength(1);
});

it('says what became of each photo', async () => {
  const r = (kind: string | null, error: string | null = null) => ({ kind, error });
  const p = (id: number, o: Row) => ({ id, filename: 'x', uploadedAt: new Date(), branch: { code: 'CN01', name: 'A' }, kind: null, page: null, bill: null, skipped: false, reads: [], ...o });
  const { service, db } = setup([
    p(1, {}),
    p(2, { reads: [r(null)] }),
    p(3, { kind: 'so_thu', reads: [r(null), r('so_thu')] }),
    p(4, { kind: 'so_thu', page: { id: 9, date: new Date('2026-12-23'), lines: [{ status: 'removed', reasons: ['already'] }] }, reads: [r('so_thu'), r('so_thu')] }),
    p(5, { kind: 'hoa_don', bill: { serial: '0012' }, reads: [r('hoa_don')] }),
    p(6, { kind: 'hoa_don', reads: [r('hoa_don', 'cũ'), r('hoa_don', 'cũ'), r('hoa_don', 'mờ')] }),
  ]);
  const { photos, reading } = await service.list();
  expect(photos.map((x) => x.state)).toEqual(['waiting', 'unsure', 'waiting', 'page', 'bill', 'failed']);
  expect([photos[3].pageId, photos[3].date, photos[4].serial, photos[5].why]).toEqual([9, '2026-12-23', '0012', 'mờ']);
  expect(photos.map((x) => x.same)).toEqual([false, false, false, true, false, false]);
  expect(reading.problem).toBe('Khóa sai');
  expect(db.photo.findMany.mock.calls[0][0].where).toMatchObject({ skipped: false });
});

it('a photo goes to the chosen branch; without a real choice it is refused', async () => {
  const { controller, photos, reading } = setup();
  const file = { originalname: Buffer.from('sổ thu.jpg').toString('latin1'), buffer: jpg('a') } as Express.Multer.File;
  const me = { id: 7 } as never;
  await controller.add(me, file, '4');
  expect(photos[0]).toMatchObject({ branchId: 4, filename: 'sổ thu.jpg' });
  expect(reading.start.mock.calls).toEqual([[4]]);
  for (const branch of [undefined, '', 'x', '0', '1.5']) await expect(controller.add(me, file, branch)).rejects.toThrow('chọn chi nhánh');
  await expect(controller.add(me, undefined)).rejects.toThrow('Chưa có ảnh');
});

it('our own copy comes before the one on Drive', async () => {
  const { db, files } = setup();
  const drive = { download: vi.fn(async () => Buffer.from('drive')) };
  const get = (driveId: string | null) => pictureOf(db as unknown as PrismaService, drive as unknown as Drive, { id: 5, driveId });
  expect([String(await get('d')), await get(null)]).toEqual(['drive', null]);
  files.push({ photoId: 5, data: Uint8Array.from(Buffer.from('ours')) });
  expect(String(await get('d'))).toBe('ours');
  expect(drive.download).toHaveBeenCalledTimes(1);
});

it('Đọc ngay: one branch, or all when none is named; nonsense never becomes "all"', () => {
  const { controller, reading } = setup();
  controller.read(3);
  controller.read();
  for (const bad of ['3', 0, 1.5, null, {}]) expect(() => controller.read(bad)).toThrow('Hãy chọn chi nhánh.');
  expect(reading.start.mock.calls).toEqual([[3], [undefined]]);
});
