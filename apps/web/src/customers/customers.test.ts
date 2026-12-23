import { expect, it } from 'vitest';
import { digits, isPhone, isPlate, phoneText } from './customers';

it('phones and plates as people type them', () => {
  expect(digits(' 284.13 ')).toBe('28413');
  expect([isPhone('0900 000.001'), isPhone('900000001'), isPhone('0100000001'), isPhone(undefined)]).toEqual([true, false, false, false]);
  expect([isPlate('284.13'), isPlate('7083'), isPlate('59X1'), isPlate('')]).toEqual([true, true, false, false]);
});

it('a phone is shown in groups; anything else as it is', () => {
  expect([phoneText('0900000001'), phoneText('12345')]).toEqual(['0900 000 001', '12345']);
});
