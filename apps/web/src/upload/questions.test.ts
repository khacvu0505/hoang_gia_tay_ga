import { describe, expect, it } from 'vitest';
import { aboutCode, answerCount } from './questions';

it('counts answers, not rows: all the rows with their own problem are one', () => {
  const codes = [{ kind: 'staff' as const, code: 'NV926', rows: 3, branchCodes: [], firstDay: null, lastDay: null }];
  expect([answerCount({ codes, words: [{ word: 'IN1', rows: 9 }] }, 83), answerCount({ codes, words: [] }, 0), answerCount({ codes: [], words: [] }, 0)]).toEqual([3, 1, 0]);
});

describe('aboutCode', () => {
  const c = { kind: 'staff' as const, code: 'NV926', rows: 3, branchCodes: ['CN05', 'CN06'], firstDay: '2026-12-08', lastDay: '2026-12-19' };
  it('says how many, where and when', () => {
    expect(aboutCode(c)).toBe('3 lượt chấm ở CN05, CN06, từ 08/12/2026 đến 19/12/2026');
    expect(aboutCode({ ...c, rows: 1, branchCodes: ['CN05'], lastDay: '2026-12-08' })).toBe('1 lượt chấm ở CN05, ngày 08/12/2026');
  });
  it('leaves out what is not known; a branch code does not repeat itself', () => {
    expect(aboutCode({ ...c, branchCodes: [], firstDay: null, lastDay: null })).toBe('3 lượt chấm');
    expect(aboutCode({ ...c, kind: 'branch', code: 'Q9', branchCodes: ['Q9'], firstDay: null, lastDay: null })).toBe('3 lượt chấm');
  });
});
