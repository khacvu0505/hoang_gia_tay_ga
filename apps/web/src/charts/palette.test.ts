import { describe, expect, it } from 'vitest';
import { labelInk, statusColors } from './palette';

describe('labelInk', () => {
  it('keeps white on blue and red, switches to near-black on yellow', () => {
    for (const dark of [false, true]) {
      const c = statusColors(dark);
      expect(labelInk(c.on_time)).toBe('#ffffff');
      expect(labelInk(c.absent)).toBe('#ffffff');
      expect(labelInk(c.late)).toBe('#0b0b0b');
    }
  });
});
