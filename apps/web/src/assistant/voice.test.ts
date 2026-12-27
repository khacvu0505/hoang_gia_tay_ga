import { expect, it } from 'vitest';
import { addWords, IDLE, listener, LONGEST, opening, PAUSE, type Sound } from './voice';

it('new words go after what is in the box', () => {
  expect(addWords('', 'Ai trễ?', 500)).toBe('Ai trễ?');
  expect(addWords('Ai trễ? ', 'Còn ai vắng?', 500)).toBe('Ai trễ? Còn ai vắng?');
  expect(addWords('Ai trễ?', '', 500)).toBe('Ai trễ?');
  expect(addWords('abc', 'def', 5)).toBe('abc d');
});

/** Loudness for so many ms, in steps of 100; what came out, without repeats. */
function run(parts: [number, number][]) {
  const l = listener(0);
  const out: [Sound, number][] = [];
  let now = 0;
  for (const [loud, ms] of parts)
    for (let i = 0; i < ms; i += 100) {
      const s = l.step(loud, (now += 100));
      if (s === 'cut' || s === 'end') out.push([s, now]);
      if (s === 'end') return out;
    }
  return out;
}
it('a pause cuts, a short breath and a knock do not', () => {
  expect(run([[0.003, 500], [0.1, 1500], [0.003, 800], [0.1, 500], [0.003, 2000]])).toEqual([['cut', 3300 + PAUSE]]);
  expect(run([[0.003, 500], [0.3, 100], [0.003, 3000]])).toEqual([]);
  expect(run([[0.02, 3000], [0.15, 1000], [0.02, 2000]]).map(([s]) => s)).toEqual(['cut']); // a fan is on
  expect(run([[0, 300], [0.02, 3500], [0.15, 1000], [0.02, 2000]]).map(([s]) => s)).toEqual(['cut']); // it is switched on
});
it('goes off when nobody speaks, and after the longest time', () => {
  expect(run([[0.003, 20_000]])).toEqual([['end', IDLE]]);
  expect(run([[0.003, 100], [0.1, 1000], [0.003, 20_000]])).toEqual([['cut', 1100 + PAUSE], ['end', 1100 + IDLE]]);
  expect(run(Array.from({ length: 100 }, (_, i) => [i % 2 ? 0.003 : 0.1, 1000] as [number, number])).at(-1)).toEqual(['end', LONGEST]);
});

it('the time to read and go on starts when the words are on the screen', () => {
  const l = listener(0);
  for (let t = 100; t <= 1000; t += 100) l.step(t < 200 ? 0.003 : 0.1, t);
  l.wait(4000);
  expect(l.step(0.003, 1000 + IDLE)).toBe('cut');
  expect(l.step(0.003, 3900 + IDLE)).toBe('quiet');
  expect(l.step(0.003, 4000 + IDLE)).toBe('end');
});

it('invites to speak only when the microphone is really open', () => {
  const mac = opening('MacBook Pro Microphone (Built-in)');
  expect([mac(0, 100), mac(0.0001, 100), mac(0, 1500)]).toEqual([false, true, true]);
  for (const label of ['AirPods của Vũ (Bluetooth)', 'AirPods của Vũ', 'Galaxy Buds2']) {
    const pods = opening(label);
    expect([pods(0.0001, 100), pods(0.02, 1900), pods(0.0001, 2000), pods(0, 2000)], label).toEqual([false, false, true, true]);
  }
});

it('knows how long it has been still: not while a piece is unfinished, and again from when the words are there', () => {
  const l = listener(0);
  l.step(0.001, 100);
  l.step(0.1, 400);
  l.step(0.001, 1000);
  expect(l.still(1000)).toBe(0);
  expect(l.step(0.001, 400 + PAUSE)).toBe('cut');
  l.wait(3000);
  expect(l.still(4500)).toBe(1500);
});
