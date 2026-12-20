import { describe, expect, it } from 'vitest';
import { fold } from './text';

describe('fold', () => {
  it('drops accents, đ and case', () => {
    expect(fold('  Đi Trễ ')).toBe('di tre');
    expect(fold('Nguyễn Văn Nam')).toBe('nguyen van nam');
    expect(fold('Dòng lỗi')).toBe('dong loi');
  });
});
