import { expect, it } from 'vitest';
import { blocker, listTimes, nextTime, resultText, type Overview } from './reports';

const o: Overview = { enabled: true, times: ['08:30'], receivers: [{ id: 1, name: 'An', channel: 'zalo' }], last: null, zalo: { ready: true, botName: 'Bot', problem: null } };

it('a new hour is never one that is already there', () => {
  expect([nextTime([]), nextTime(['09:00']), nextTime(['09:00', '18:00'])]).toEqual(['09:00', '18:00', '12:00']);
});

it('says what happened in plain words', () => {
  expect(resultText({ sent: 2, total: 2, note: null })).toBe('đã gửi 2/2 người');
  expect(resultText({ sent: 1, total: 2, note: 'An: đã hết số tin' })).toBe('đã gửi 1/2 người. Chưa gửi được: An: đã hết số tin');
  expect(resultText({ sent: 0, total: 0, note: 'Chưa có người nhận' })).toBe('chưa gửi. Chưa có người nhận');
});

it('warns only when it is on and cannot send', () => {
  expect(blocker(o)).toBeNull();
  expect(blocker({ ...o, enabled: false, receivers: [] })).toBeNull();
  expect(blocker({ ...o, receivers: [] })).toMatch(/người nhận/);
  expect(blocker({ ...o, zalo: { ready: false, botName: null, problem: null } })).toMatch(/Zalo/);
});

it('lists the hours as a sentence', () => {
  expect([['08:30'], ['08:30', '18:00'], ['08:30', '12:00', '18:00']].map(listTimes)).toEqual(['08:30', '08:30 và 18:00', '08:30, 12:00 và 18:00']);
});
