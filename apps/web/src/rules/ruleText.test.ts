import { describe, expect, it } from 'vitest';
import { ruleExample } from './ruleText';

describe('ruleExample', () => {
  it('no grace: 07:30 on time, 07:36 late 6 min', () => {
    expect(ruleExample('07:30', 0, '17:30')).toBe('Vào lúc 07:30 vẫn đúng giờ; vào 07:36 là trễ 6 phút (tính từ 07:30). Ra trước 17:30 là về sớm.');
  });
  it('5 min grace: 07:35 on time, 07:41 late 11 min (counted from 07:30)', () => {
    expect(ruleExample('07:30', 5, '17:30')).toContain('Vào lúc 07:35 vẫn đúng giờ; vào 07:41 là trễ 11 phút (tính từ 07:30');
  });
});
