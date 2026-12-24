import { expect, it } from 'vitest';
import { isWaiting, mayType, refused, stateText, type Uploaded } from './uploads';

const p = (o: Partial<Uploaded>): Uploaded => ({ id: 1, branch: { code: 'CN01', name: 'A' }, filename: 'x.jpg', uploadedAt: '2026-12-24T02:00:00Z', state: 'waiting', pageId: null, date: null, same: false, serial: null, why: null, ...o });

it('says what became of a photo', () => {
  const all = [p({}), p({ state: 'page', date: '2026-12-23' }), p({ state: 'page' }), p({ state: 'bill', serial: '0012' }), p({ state: 'bill' }), p({ state: 'unsure' }), p({ state: 'failed', why: 'Ảnh mờ.' })];
  expect(all.map((x) => stateText(x, true))).toEqual(['Đang chờ đọc', 'Sổ thu ngày 23/12', 'Sổ thu chưa rõ ngày', 'Hóa đơn số 0012', 'Hóa đơn', 'Chưa rõ là sổ thu hay hóa đơn', 'Không đọc được. Ảnh mờ.']);
  expect(stateText(p({ state: 'page', date: '2026-12-23', same: true }), true)).toBe('Sổ thu ngày 23/12 (trùng, đã bỏ qua)');
  expect(stateText(p({}), false)).toBe('Đã giữ ảnh, chưa đọc');
});

it('refuses what cannot be read before sending it', () => {
  expect(refused({ type: 'image/jpeg', size: 4e6 })).toBeNull();
  for (const type of ['image/heic', 'application/pdf', '']) expect(refused({ type, size: 1 })).toMatch(/JPG/);
  expect(refused({ type: 'image/png', size: 21 * 1024 * 1024 })).toMatch(/20 MB/);
});

it('typing by hand is offered where the software does not get there by itself', () => {
  const busy = { on: true, running: true, problem: null };
  expect(['unsure', 'failed', 'waiting', 'page', 'bill'].map((state) => mayType(p({ state: state as Uploaded['state'] }), busy))).toEqual([true, true, false, false, false]);
  for (const o of [{ on: false }, { running: false }, { problem: 'Hết tiền' }]) expect(mayType(p({}), { ...busy, ...o })).toBe(true);
});

it('looks again only while something can still change', () => {
  const reading = { on: true, running: false, problem: null };
  expect([isWaiting({ reading, photos: [p({})] }), isWaiting({ reading: { ...reading, on: false }, photos: [p({})] }), isWaiting({ reading, photos: [p({ state: 'bill' })] })]).toEqual([true, false, false]);
});
