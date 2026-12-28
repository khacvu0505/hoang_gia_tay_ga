// The dates of Marketing. No database, nothing is sent.
import { addDays, isDue, liveFromOf, type Message, pickDue, repairRange, sendDay, stateOf, type Visitor } from './due.js';

const msg = (over: Partial<Message> = {}): Message => ({ id: 1, wait: { n: 6, unit: 'month' }, hour: 9, endDay: null, liveFrom: '2026-12-29', ...over });
const who = (customerId: number, lastRepair: string, done: number[] = []): Visitor => ({ customerId, phone: `090000000${customerId}`, lastRepair, done });

describe('day to send', () => {
  it('counts days and months, over the end of the year', () => {
    expect(sendDay('2026-12-31', { n: 1, unit: 'day' })).toBe('2027-01-01');
    expect(sendDay('2026-11-15', { n: 3, unit: 'month' })).toBe('2027-02-15');
    expect(sendDay('2026-06-29', { n: 6, unit: 'month' })).toBe('2026-12-29');
    expect(sendDay('2026-12-10', { n: 12, unit: 'month' })).toBe('2027-12-10');
  });
  it('a month without that day: its last day', () => {
    expect(sendDay('2026-08-31', { n: 6, unit: 'month' })).toBe('2027-02-28');
    expect(sendDay('2027-08-31', { n: 6, unit: 'month' })).toBe('2028-02-29');
  });
});

describe('start and end', () => {
  it('the first sending is tomorrow at the earliest', () => {
    expect(liveFromOf('2026-12-01', '2026-12-28')).toBe('2026-12-29');
    expect(liveFromOf('2026-12-28', '2026-12-28')).toBe('2026-12-29');
    expect(liveFromOf('2027-01-05', '2026-12-28')).toBe('2027-01-05');
  });
  it('draft, not started, running, ended; the end day still sends', () => {
    const m = msg({ liveFrom: '2027-01-05', endDay: '2027-01-31' });
    expect(['2027-01-04', '2027-01-05', '2027-01-31', '2027-02-01'].map((d) => stateOf(m, d))).toEqual(['soon', 'running', 'running', 'ended']);
    expect(stateOf(msg({ liveFrom: null, endDay: '2020-01-01' }), '2027-01-05')).toBe('draft');
    expect(stateOf(msg(), '2036-01-01')).toBe('running');
  });
  it('sends nothing as a draft, before the start or after the end, not even a late one', () => {
    expect(isDue(msg({ liveFrom: null }), '2026-06-29', '2026-12-29')).toBe(false);
    expect(isDue(msg({ liveFrom: '2027-01-05' }), '2026-06-29', '2026-12-29')).toBe(false);
    expect(isDue(msg({ endDay: '2026-12-29' }), '2026-06-29', '2026-12-29')).toBe(true);
    expect(isDue(msg({ endDay: '2026-12-29' }), '2026-06-29', '2026-12-30')).toBe(false);
  });
});

describe('who is due', () => {
  it('only people who reach the day from the start on (agreed 28/12)', () => {
    const on = (last: string, day: string) => isDue(msg(), last, day);
    expect(on('2026-03-10', '2026-12-29')).toBe(false); // long past
    expect(on('2026-06-28', '2026-12-29')).toBe(false); // one day before the start: the late days do not reach back over it
    expect(on('2026-06-29', '2026-12-29')).toBe(true);
    expect(on('2026-08-15', '2026-12-29')).toBe(false);
    expect(on('2026-08-15', '2027-02-15')).toBe(true);
  });
  it('a sổ thu approved late: up to 3 days, then not any more', () => {
    const thanks = msg({ wait: { n: 1, unit: 'day' } });
    expect(['2026-12-31', '2027-01-01', '2027-01-04', '2027-01-05'].map((d) => isDue(thanks, '2026-12-31', d))).toEqual([false, true, true, false]);
  });
});

describe('the list of a day', () => {
  const thanks = msg({ id: 2, wait: { n: 1, unit: 'day' } });
  const second = msg({ id: 1, wait: { n: 2, unit: 'day' } });
  it('one repair gets a message once; a new repair counts again', () => {
    expect(pickDue([thanks], [who(7, '2026-12-28')], '2026-12-29')).toEqual([{ messageId: 2, customerId: 7, phone: '0900000007', lastRepair: '2026-12-28' }]);
    expect(pickDue([thanks], [who(7, '2026-12-28', [2])], '2026-12-30')).toEqual([]);
    expect(pickDue([thanks], [who(7, '2027-01-10')], '2027-01-11')).toHaveLength(1);
  });
  it('one message a day for a person: the shorter wait first, the other the day after', () => {
    const ids = (day: string, done: number[]) => pickDue([second, thanks], [who(7, '2026-12-28', done)], day).map((d) => d.messageId);
    expect(ids('2026-12-30', [])).toEqual([2]);
    expect(ids('2026-12-31', [2])).toEqual([1]);
  });
  it('several people, each with the message that fits', () => {
    const got = pickDue([msg(), thanks], [who(1, '2026-06-29'), who(2, '2026-12-28'), who(3, '2026-10-01')], '2026-12-29');
    expect(got.map((d) => [d.customerId, d.messageId])).toEqual([[1, 1], [2, 2]]);
  });
});

describe('the days asked from the database', () => {
  it('nothing for a message that does not run', () => {
    expect(repairRange(msg({ liveFrom: null }), '2026-12-29')).toBeNull();
    expect(repairRange(msg({ endDay: '2026-12-28', liveFrom: '2026-12-01' }), '2026-12-29')).toBeNull();
  });
  it('miss nobody and are at most 3 days too wide, on every day of two years with a 29/02', () => {
    for (const wait of [{ n: 1, unit: 'day' }, { n: 1, unit: 'month' }, { n: 3, unit: 'month' }, { n: 6, unit: 'month' }] as const) {
      const m = msg({ wait, liveFrom: '2027-01-01' });
      for (let day = '2027-01-01'; day < '2029-01-01'; day = addDays(day, 1)) {
        const { from, to } = repairRange(m, day)!;
        const due: string[] = [];
        for (let d = addDays(from, -10); d <= addDays(to, 10); d = addDays(d, 1)) if (isDue(m, d, day)) due.push(d);
        if (due.some((d) => d < from || d > to)) throw new Error(`${wait.n} ${wait.unit}, ${day}: ${due.join()} outside ${from}..${to}`);
        expect((Date.parse(to) - Date.parse(from)) / 86_400_000).toBeLessThanOrEqual(9);
      }
    }
  });
});
