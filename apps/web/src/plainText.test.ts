import { expect, it } from 'vitest';
import { readTime, showTime, showType } from './plainText';

it.each([
  ['2026-12-21 07:25:09', '07:25 21/12/2026'],
  ['21/12/2026 7:05', '07:05 21/12/2026'],
  ['21/12/2026 7h30', '07:30 21/12/2026'],
  ['2026-12-21 25:61:00', '2026-12-21 25:61:00'],
  ['31/02/2026 07:00', '31/02/2026 07:00'],
  ['không rõ', 'không rõ'],
  ['', ''],
])('showTime %s', (raw, shown) => expect(showTime(raw)).toBe(shown));

it('keeps the seconds, so saving an untouched time does not make a second punch', () => {
  expect(readTime('2026-12-21 07:25:09')?.format('HH:mm:ss')).toBe('07:25:09');
});

it('showType', () => {
  expect(['in', 'OUT', 'Vào', 'ra', 'IN1', undefined].map(showType)).toEqual(['Vào', 'Ra', 'Vào', 'Ra', 'IN1', '']);
});
