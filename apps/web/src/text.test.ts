import { describe, expect, it } from 'vitest';
import { fold, foldSearch } from './text';

describe('fold', () => {
  it('drops accents, đ and case', () => {
    expect(fold('  Đi Trễ ')).toBe('di tre');
    expect(fold('Nguyễn Văn Nam')).toBe('nguyen van nam');
    expect(fold('Dòng lỗi')).toBe('dong loi');
  });
});

it('foldSearch finds names typed without accents', () => {
  const o = { label: 'Nguyễn Văn Đức (NV001, CN01)' };
  expect(foldSearch.filterOption('nguyen van d', o)).toBe(true);
  expect(foldSearch.filterOption('NV001', o)).toBe(true);
  expect(foldSearch.filterOption('tran', o)).toBe(false);
});
