import { expect, it } from 'vitest';
import { digits, isPhone, isPlate, linkOf, phoneText, readLink } from './customers';

it('phones and plates as people type them', () => {
  expect(digits(' 284.13 ')).toBe('28413');
  expect([isPhone('0900 000.001'), isPhone('900000001'), isPhone('0100000001'), isPhone(undefined)]).toEqual([true, false, false, false]);
  expect([isPlate('284.13'), isPlate('7083'), isPlate('59X1'), isPlate('')]).toEqual([true, true, false, false]);
});

it('the address of a customer, and of visits without a phone', () => {
  expect([linkOf(5, '10002'), linkOf(null, '01234')]).toEqual(['id=5', 'plate=01234']);
  expect(['#/customers?id=5', '#/customers?plate=01234', '#/customers', '#/customers?plate=../x', '#/customers?id=x'].map(readLink)).toEqual(['id=5', 'plate=01234', null, null, null]);
});

it('a phone is shown in groups; anything else as it is', () => {
  expect([phoneText('0900000001'), phoneText('12345')]).toEqual(['0900 000 001', '12345']);
});
