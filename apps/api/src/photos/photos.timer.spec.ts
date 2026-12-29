// The clock that has the waiting photos read.
import { PhotosTimer } from './photos.timer.js';
import type { ReadingService } from './reading.service.js';

const at = (s: string, day = 22) => Date.parse(`2026-12-${day}T${s}:00+07:00`);
function clock() {
  const start = vi.fn(async () => {});
  const timer = new PhotosTimer({ start } as unknown as ReadingService);
  return { runs: (...times: number[]) => times.map((t) => (timer.tick(t), start.mock.calls.length)) };
}

it('reads at 7:00 and 22:00, once each, every day', () => {
  expect(clock().runs(at('06:59'), at('07:00'), at('07:01'), at('15:00'), at('22:00'), at('22:01'), at('07:00', 23))).toEqual([0, 1, 1, 1, 2, 2, 3]);
});
it('the server was off at that time: only when it is back within the hour, or every restart would read', () => {
  expect(clock().runs(at('22:40'), at('22:41'))).toEqual([1, 1]);
  expect(clock().runs(at('15:00'), at('23:30'))).toEqual([0, 0]);
});
