import dayjs from 'dayjs';
import { expect, it, vi } from 'vitest';

vi.stubGlobal('window', { location: { href: 'http://localhost:5173/#/sources' } });
const { fixText, lastText, progressOf, readingText, stateOf } = await import('./telegram');

const b = (bot: 'ok' | 'member' | 'out' | null, today = 0) => ({ id: 1, code: 'CN01', name: 'A · B', group: bot && { id: 1, title: 'x', bot }, today, waiting: 0, lastAt: null });
it('a broken bot comes before the number of photos', () => {
  expect([b(null), b('out', 5), b('member', 5), b('ok', 5), b('ok')].map((x) => stateOf(x))).toEqual([
    { look: 'wait', text: 'Chưa có nhóm' },
    { look: 'bad', text: 'Bot bị xóa khỏi nhóm' },
    { look: 'bad', text: 'Bot chưa có quyền quản trị' },
    { look: 'ok', text: 'Đang nhận' },
    { look: 'wait', text: 'Hôm nay chưa gửi' },
  ]);
  expect([fixText('ok'), fixText('out')]).toEqual([null, 'Thêm bot lại vào nhóm và đặt làm quản trị viên.']);
});
it('the newest photo: the hour today, else the day', () => {
  const now = dayjs('2026-12-29T18:00:00');
  expect([lastText('2026-12-29T17:05:00', now), lastText('2026-12-28T17:05:00', now), lastText(null, now)]).toEqual(['17:05', '28/12', '–']);
});
it('what waits to be read, and the money', () => {
  const r = { on: true as const, running: false, problem: null, waiting: 31, failed: 0, unsure: [], spentUsd: 0.1234, limitUsd: 10 };
  expect(readingText(r)).toBe('31 ảnh chờ đọc. Tự đọc lúc 22:00 và 7:00. Tiền đọc ảnh tháng này: khoảng 0,12 / 10 USD.');
  expect(readingText({ ...r, running: true })).toMatch(/^Tự đọc lúc/);
  expect(readingText({ ...r, waiting: 0 })).toMatch(/^Không còn ảnh/);
  expect(readingText({ on: false })).toContain('đang tắt');
});
it('how far the reading is', () => {
  const run = { branchId: 21, total: 6, failed: 1 };
  expect(progressOf(run, 4, true, 1)).toEqual({ done: 2, total: 6, text: 'Đang đọc ảnh, xong 2/6.' });
  expect(progressOf(run, 0, true, 1).text).toBe('Đã đọc 6 ảnh, đang so khớp với sổ thu.');
  expect(progressOf(run, 0, false, 1).text).toBe('Đã đọc xong 6 ảnh.');
  expect(progressOf(run, 0, false, 2).text).toBe('Xong 6 ảnh. 1 ảnh không đọc được.');
  expect(progressOf(run, 4, false, 1).text).toBe('Dừng ở 2/6 ảnh.'); // the limit of the month, or no connection
  expect(progressOf({ ...run, end: { left: 0, failed: 1 } }, 3, false, 4).text).toBe('Đã đọc xong 6 ảnh.'); // three new ones since
  expect(progressOf(run, 8, true, 1)).toMatchObject({ done: 0, total: 8 }); // two more came in
});
