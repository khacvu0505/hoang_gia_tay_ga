// A person says which paper a photo shows. What a person settled, or entered, must never go.
import type { PrismaService } from '../prisma/prisma.service.js';
import { KindService, parsePhotoKind } from './kind.service.js';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function setup(photo: Row) {
  const done: [string, Row][] = [];
  const log = (name: string) => async (q: Row) => void done.push([name, q]);
  const db: Row = {
    $executeRaw: async () => 0,
    $transaction: (f: (tx: Row) => unknown) => f(db),
    photo: {
      findUnique: async ({ where }: Row) => (where.id === 1 ? { branchId: 1 } : null),
      findUniqueOrThrow: async () => ({ kind: null, skipped: false, page: null, bill: null, ...photo }),
      update: log('photo'),
    },
    ledgerPage: { delete: log('page') },
    repairBill: { delete: log('bill'), updateMany: log('free') },
    vehicle: { deleteMany: log('vehicle') },
    customer: { deleteMany: log('customer') },
  };
  return { service: new KindService(db as unknown as PrismaService), done };
}
const line = (id: number, reviews = 0) => ({ id, customerId: id * 10, vehicleId: null, _count: { reviews } });

it('a photo the app was not sure of gets its type, or is skipped', async () => {
  const a = setup({});
  await a.service.set(1, 'so_thu');
  expect(a.done).toEqual([['photo', { where: { id: 1 }, data: { kind: 'so_thu', skipped: false } }]]);
  const b = setup({});
  await b.service.set(1, null);
  expect(b.done[0][1].data).toEqual({ skipped: true });
  await expect(b.service.set(2, null)).rejects.toThrow('Không có ảnh này');
});

it('the same type again changes nothing', async () => {
  const { service, done } = setup({ kind: 'so_thu', page: { id: 5, lines: [line(1)] } });
  await service.set(1, 'so_thu');
  expect(done).toEqual([]);
});

it('sorted wrong: the page goes, its hóa đơn are free again, and only customers nobody else needs go', async () => {
  const { service, done } = setup({ kind: 'so_thu', page: { id: 5, lines: [line(1), line(2)] } });
  await service.set(1, 'hoa_don');
  expect(done.map(([n]) => n)).toEqual(['free', 'page', 'vehicle', 'customer', 'photo']);
  expect(done[0][1]).toMatchObject({ where: { lineId: { in: [1, 2] } }, data: { lineId: null, status: 'draft' } });
  expect(done[3][1].where).toEqual({ id: { in: [10, 20] }, byHand: false, lines: { none: {} }, vehicles: { none: { byHand: true } } });
});

it('is refused once a person has worked on it, or a hóa đơn is joined', async () => {
  for (const photo of [
    { kind: 'so_thu', page: { id: 5, lines: [line(1), line(2, 1)] } },
    { kind: 'hoa_don', bill: { id: 6, status: 'confirmed', _count: { reviews: 0 } } },
    { kind: 'hoa_don', bill: { id: 6, status: 'removed', _count: { reviews: 1 } } },
  ]) {
    const { service, done } = setup(photo);
    await expect(service.set(1, photo.kind === 'so_thu' ? 'hoa_don' : 'so_thu')).rejects.toThrow('không đổi loại được nữa');
    expect(done).toEqual([]);
  }
  const free = setup({ kind: 'hoa_don', bill: { id: 6, status: 'draft', _count: { reviews: 0 } } });
  await free.service.set(1, 'so_thu');
  expect(free.done.map(([n]) => n)).toEqual(['bill', 'photo']);
});

it('only the three answers are taken', () => {
  expect(['so_thu', 'hoa_don', 'skip'].map((kind) => parsePhotoKind({ kind }))).toEqual(['so_thu', 'hoa_don', null]);
  for (const bad of [null, {}, { kind: null }, { kind: 'other' }]) expect(() => parsePhotoKind(bad)).toThrow('Hãy chọn');
});
