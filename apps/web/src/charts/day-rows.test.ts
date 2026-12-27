import { describe, expect, it } from 'vitest';
import { gapRuns, inMillions, rowsFor } from './day-rows';

describe('rows of days', () => {
  it('one row on a computer, more where the amounts do not fit', () => {
    expect(rowsFor(860, 31, false)).toEqual({ rows: 1, per: 31 });
    expect(rowsFor(540, 31, false)).toEqual({ rows: 2, per: 16 });
    expect(rowsFor(311, 31, false)).toEqual({ rows: 3, per: 11 });
    expect(rowsFor(860, 31, true).rows).toBe(2);
    expect(rowsFor(0, 28, false)).toEqual({ rows: 1, per: 28 });
  });
});

describe('missing days', () => {
  const missing = new Set([3, 4, 5, 9, 10]);
  const runs = (a: number, z: number, why = (_: number) => 'x') => gapRuns(a, z, (i) => missing.has(i), why).map((r) => [r.start, r.end]);
  it('days in a row are one box', () => expect(runs(0, 12)).toEqual([[3, 6], [9, 11]]));
  it('a box stops at the end of its row', () => expect([runs(0, 5), runs(5, 12)]).toEqual([[[3, 5]], [[5, 6], [9, 11]]]));
  it('waiting for a yes and not there are two boxes', () => expect(runs(0, 6, (i) => (i < 5 ? 'chờ duyệt' : 'chưa có'))).toEqual([[3, 5], [5, 6]]));
});

it('the amounts: whole numbers for the company, one decimal for a branch', () => {
  expect([inMillions(264_400_000, 328e6), inMillions(9_610_000, 328e6), inMillions(1_024_000_000, 1100e6)]).toEqual(['264', '10', '1.024']);
  expect([inMillions(9_610_000, 9.61e6), inMillions(8_000_000, 9.61e6), inMillions(0, 9.61e6)]).toEqual(['9,6', '8,0', '0,0']);
});
