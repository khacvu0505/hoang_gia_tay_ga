import { expect, it } from 'vitest';
import { between } from '../look/motion';
import { curve, dayMarks, floorOf, niceStep, parts } from './curve';

const numbers = (d: string) => (d.match(/-?\d+\.\d+/g) ?? []).map(Number);

it('the line never goes above or below the days it joins', () => {
  const ys = [10, 90, 90, 20, 60];
  const n = numbers(curve(ys.map((y, i) => [i * 10, y])));
  const drawn = n.filter((_, i) => i % 2 === 1);
  expect(Math.max(...drawn)).toBe(90);
  expect(Math.min(...drawn)).toBe(10);
  expect(curve([])).toBe('');
  expect(curve([[5, 5]])).toBe('M5.0 5.0h.01');
});
it('a missing day breaks the line', () => {
  expect(parts([1, null, 3, 4], (i) => i, (v) => v)).toEqual([[[0, 1]], [[2, 3], [3, 4]]]);
  expect(parts([null, null], (i) => i, (v) => v)).toEqual([]);
});
it('the bottom is a round number under the lowest day', () => {
  expect(floorOf([244e6, 327e6, 262e6])).toBe(200e6);
  expect(floorOf([0, 5])).toBe(0);
  expect(floorOf([7, 7])).toBe(3);
  expect(floorOf([])).toBe(0);
});
it('steps and day numbers', () => {
  expect(niceStep(330e6)).toBe(100e6);
  expect(dayMarks(31, 21)).toEqual([0, 4, 9, 14, 21, 24, 30]);
  expect(dayMarks(30, 29)).toEqual([0, 4, 9, 14, 19, 24, 29]);
  expect(dayMarks(31, 0)).toEqual([0, 4, 9, 14, 19, 24, 30]);
});
it('numbers travel from old to new; a new or unknown one does not', () => {
  expect(between({ v: [0, null, 5] }, { v: [10, 7, null, 3] }, 1)).toEqual({ v: [10, 7, null, 3] });
  const half = between({ v: [0, null, 5] }, { v: [10, 7, null, 3] }, 0.5).v;
  expect(half[0]).toBeGreaterThan(5);
  expect(half.slice(1)).toEqual([7, null, 3]);
  // From 2 weeks to 4 days: at the very first moment there are already 4 numbers.
  expect(between({ v: [14, 13] }, { v: [15, 16, 11, 10] }, 0)).toEqual({ v: [14, 13, 11, 10] });
});
