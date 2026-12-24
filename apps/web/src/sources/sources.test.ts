import { expect, it, vi } from 'vitest';

vi.stubGlobal('window', { location: { href: 'http://localhost:5173/#/sources' } });
const { dailyTask, dayState, PUSH_URL } = await import('./sources');

const T = '2026-12-22';
const d = (x: object) => ({ date: '2026-12-18', received: 0, missing: 0, missingCodes: [] as string[], closed: 0, companyClosed: false, ...x });
it.each([
  ['all branches', d({ received: 22 }), 'full'],
  ['some missing', d({ received: 20, missing: 2 }), 'partial'],
  ['closed branches are not missing', d({ received: 20, closed: 2 }), 'full'],
  ['nothing came', d({}), 'none'],
  ['nothing came, only some closed', d({ missing: 20, closed: 2 }), 'none'],
  ['whole company closed', d({ companyClosed: true }), 'closed'],
  ['closed, but data came', d({ received: 1, companyClosed: true }), 'full'],
  ['today, nothing yet', d({ date: T }), 'waiting'],
])('%s', (_n, day, kind) => expect(dayState(day, T).kind).toBe(kind));

it('dailyTask: names the missing days and branches, not today, not the days before the first data', () => {
  const day = (n: number, x: object = {}) => d({ date: `2026-12-${n}`, received: 22, ...x });
  const none = { received: 0 };
  expect(dailyTask([day(20), day(21), day(22, none)], T)).toEqual({ done: true, lines: ['Đã đủ dữ liệu đến hết hôm qua.'] });
  expect(dailyTask([day(17, none), day(18), day(19, none), day(20, { received: 20, missing: 2, missingCodes: ['CN04', 'CN09'] }), day(21, none), day(22, none)], T)).toEqual({
    done: false,
    lines: ['Chưa có dữ liệu ngày 19/12, 21/12.', 'Ngày 20/12 còn thiếu 2 chi nhánh: CN04, CN09.'],
  });
  expect(dailyTask([day(20, none), day(21, none)], T).lines).toEqual(['Chưa có dữ liệu chấm công trong 14 ngày gần đây.']);
  expect(dailyTask([day(20), day(21, { received: 0, companyClosed: true })], T).done).toBe(true);
});

it('the address for technicians is absolute', () => expect(PUSH_URL).toBe('http://localhost:5173/api/ingest/attendance'));
