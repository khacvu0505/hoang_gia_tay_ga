import { expect, it } from 'vitest';
import { between } from '../look/motion';
import { curve, niceStep } from './curve';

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
it('steps are round numbers', () => {
  expect(niceStep(330e6)).toBe(100e6);
});
it('numbers travel from old to new; a new or unknown one does not', () => {
  expect(between({ v: [0, null, 5] }, { v: [10, 7, null, 3] }, 1)).toEqual({ v: [10, 7, null, 3] });
  const half = between({ v: [0, null, 5] }, { v: [10, 7, null, 3] }, 0.5).v;
  expect(half[0]).toBeGreaterThan(5);
  expect(half.slice(1)).toEqual([7, null, 3]);
  // From 2 weeks to 4 days: at the very first moment there are already 4 numbers.
  expect(between({ v: [14, 13] }, { v: [15, 16, 11, 10] }, 0)).toEqual({ v: [14, 13, 11, 10] });
});
