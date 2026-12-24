import { describe, expect, it } from 'vitest';
import { filterStaff, rebuildError, retryText, staffState, type Staff } from './catalog';

const T = '2026-12-22';
const s = (id: number, name: string, branchId: number, x: Partial<Staff> = {}): Staff => ({
  id, name, code: `NV00${id}`, branch: { id: branchId, code: `CN0${branchId}`, name: '' }, startDate: null, endDate: null, aliases: [], next: null, moves: [], canDelete: false, ...x,
});

it('staffState: both ends are working days', () => {
  expect(staffState({ startDate: null, endDate: null }, T)).toBe('working');
  expect(staffState({ startDate: T, endDate: T }, T)).toBe('working');
  expect(staffState({ startDate: null, endDate: '2026-12-21' }, T)).toBe('left');
  expect(staffState({ startDate: '2026-12-23', endDate: null }, T)).toBe('soon');
});

describe('filterStaff', () => {
  const list = [s(1, 'Đặng Văn An', 1), s(2, 'Lê Bình', 2, { endDate: '2026-12-01' }), s(3, 'Trần Chi', 2, { aliases: [{ id: 1, code: '0012' }] }), s(4, 'Vũ Dũng', 1, { startDate: '2027-01-02' })];
  const ids = (f: Partial<Parameters<typeof filterStaff>[1]>) => filterStaff(list, { text: '', branchId: null, show: 'working', ...f }, T).map((x) => x.id);
  it('by status, branch and text without accents', () => {
    expect(ids({})).toEqual([1, 3, 4]);
    expect(ids({ show: 'left' })).toEqual([2]);
    expect(ids({ show: 'all', branchId: 2 })).toEqual([2, 3]);
    expect(ids({ text: 'dang van' })).toEqual([1]);
    expect(ids({ text: '0012' })).toEqual([3]);
    expect(ids({ text: 'nv00', show: 'all' })).toEqual([1, 2, 3, 4]);
  });
});

it('retryText names only what happened', () => {
  expect(retryText({ fixed: 0, duplicates: 0, stillBad: 0, summary: null })).toBe('');
  expect(retryText({ fixed: 3, duplicates: 0, stillBad: 1, summary: null })).toBe('3 dòng đang chờ đã được nhận, 1 dòng vẫn cần xử lý.');
});

it('rebuildError finds the first failure', () => {
  expect(rebuildError(null, { from: T, to: T }, undefined)).toBeNull();
  expect(rebuildError({ from: T, to: T }, { error: 'db down' })).toBe('db down');
});
