import { expect, it } from 'vitest';
import { clock, dayError, inOrder, longDay, type Message, nearest, peopleText, planText, plusDays, sampleDay, sentText, timeText, waitText } from './messages';

const TODAY = '2026-12-28';
const m = (o: Partial<Message> = {}): Message => ({
  id: 1, group: 'service', waitN: 3, waitUnit: 'month', template: { key: 'service', name: 'Nhắc bảo dưỡng định kỳ', price: 300 }, hour: 9, nextOn: '2026-12-29', startDay: '2026-12-01', endDay: null, liveFrom: '2026-12-01', liveBy: 'Kế toán',
  state: 'running', started: true, people: 1431, next: 14, sentMonth: 0, ...o,
});

it('says what each state will do', () => {
  expect(planText(m())).toBe('9:00 mỗi ngày, lần tới 14 khách. Từ 01/12/2026');
  expect(planText(m({ endDay: '2027-03-31' }))).toBe('9:00 mỗi ngày, lần tới 14 khách. Từ 01/12/2026, đến hết 31/03/2027');
  expect(planText(m({ state: 'soon', hour: 14, liveFrom: '2027-01-05', endDay: '2027-01-31' }))).toBe('14:00 mỗi ngày. Bắt đầu 05/01/2027, đến hết 31/01/2027');
  expect(planText(m({ state: 'draft', liveFrom: null }))).toBe('Đang là nháp, không gửi cho ai');
  expect(planText(m({ state: 'ended', endDay: '2026-12-20' }))).toBe('Đã dừng sau ngày 20/12/2026');
});

it('names the size of each group', () => {
  expect(peopleText(m(), TODAY)).toBe('1.431 khách tới hạn trong tháng 12');
  expect(peopleText(m({ group: 'repaired', people: 186 }), TODAY)).toBe('186 khách trong 7 ngày qua');
  expect(peopleText(m({ group: 'away', people: 0 }), '2027-01-03')).toBe('0 khách chưa quay lại');
  expect([waitText(1, 'day'), waitText(6, 'month')]).toEqual(['1 ngày', '6 tháng']);
});

it('says when: this morning, tomorrow, or the day', () => {
  expect(['2026-12-28', '2026-12-29', '2027-01-05'].map((d) => timeText(9, d, TODAY))).toEqual(['9:00 sáng nay', '9:00 sáng mai', '9:00 ngày 05/01/2027']);
  expect([12, 14, 18].map((h) => timeText(h, TODAY, TODAY))).toEqual(['12:00 trưa nay', '14:00 chiều nay', '18:00 tối nay']);
  expect(plusDays('2026-12-31', 1)).toBe('2027-01-01');
  expect([longDay(TODAY), longDay('2026-12-27')]).toEqual(['Thứ Hai 28/12/2026', 'Chủ nhật 27/12/2026']);
  expect([sampleDay(TODAY, 1, 'day'), sampleDay('2027-05-31', 3, 'month')]).toEqual(['27/12/2026', '28/02/2027']);
  expect(clock('2026-12-29T02:00:05.000Z')).toBe('09:00');
});

it('the box on top follows the messages that run', () => {
  expect(nearest([])).toBeNull();
  expect(nearest([m({ state: 'draft' }), m({ state: 'soon' }), m({ state: 'ended' })])).toBeNull();
  const today = m({ id: 1, hour: 14, nextOn: TODAY, next: 9 });
  expect(nearest([m({ id: 2, next: 5 }), today, m({ id: 3, hour: 14, nextOn: TODAY, next: 2 })])).toMatchObject({ hour: 14, day: TODAY, people: 11, own: [{ id: 1 }, { id: 3 }], later: { hour: 9, day: '2026-12-29', people: 5 } });
  expect(nearest([{ ...today, next: 0 }, m({ id: 2, hour: 10, next: 5 }), m({ id: 3, next: 0 })])).toMatchObject({ hour: 10, people: 5, later: null }); // nobody today: the one with people
  expect(nearest([{ ...today, next: 0 }, m({ next: 0 })])).toMatchObject({ hour: 14, people: 0, later: null });
});

it('checks the days like the API', () => {
  expect(dayError(null, null, false, TODAY)).toMatch(/bắt đầu/);
  expect(dayError('2027-01-05', null, false, TODAY)).toBeNull();
  expect(dayError('2027-01-05', '2027-01-05', false, TODAY)).toBeNull(); // the end day itself still sends
  expect(dayError('2027-01-05', '2027-01-04', false, TODAY)).toMatch(/kết thúc/);
  expect(dayError('2026-12-01', '2026-12-28', false, TODAY)).toMatch(/kết thúc/); // a Nháp starts tomorrow at the earliest
  expect(dayError('2026-12-01', '2026-12-28', true, TODAY)).toBeNull();
  expect(dayError('2026-12-01', '2026-12-27', true, TODAY)).toMatch(/kết thúc/);
});

it('puts the rows by group, then the shorter wait', () => {
  const l = [m({ id: 1, group: 'away', waitN: 6 }), m({ id: 2, waitN: 4 }), m({ id: 3, waitN: 2 }), m({ id: 4, group: 'repaired', waitN: 1, waitUnit: 'day' }), m({ id: 5, waitN: 2 })];
  expect(inOrder(l).map((x) => x.id)).toEqual([4, 3, 5, 2, 1]);
});

it('never says a trial row reached a phone', () => {
  for (const state of ['sending', 'sent', 'delivered', 'failed', 'unknown'] as const) expect(sentText({ state, reason: null }, true).text).toBe('Chạy thử, không gửi thật');
  expect(sentText({ state: 'failed', reason: 'Số này không có Zalo' }, false)).toEqual({ tone: 'bad', text: 'Không gửi được', more: 'Số này không có Zalo' });
  expect(sentText({ state: 'sent', reason: null }, false).tone).toBe('wait');
});
