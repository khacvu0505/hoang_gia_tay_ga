import { describe, expect, it } from 'vitest';
import type { DayRow } from './attendanceDay';
import { chartRange, daysBetween } from './dailyCounts';

const row = (date: string, o: Partial<DayRow> = {}): DayRow => ({ date, staffTotal: 152, present: 148, late: 10, absent: 4, early: 5, missingOut: 0, off: 0, branchesMissing: 0, branchesClosed: 0, avgLateMin: null, ...o });

describe('days of the chart', () => {
  const meta = { firstDate: '2026-11-01', lastDate: '2026-12-20' };
  it('stays on the newest days while the chosen day is among them', () => {
    expect(chartRange('2026-12-20', meta, 14)).toEqual(['2026-12-07', '2026-12-20']);
    expect(chartRange('2026-12-07', meta, 14)).toEqual(['2026-12-07', '2026-12-20']);
    expect(chartRange('2026-12-06', meta, 14)).toEqual(['2026-11-23', '2026-12-06']);
    expect(chartRange('2026-12-06', meta, 30)).toEqual(['2026-11-21', '2026-12-20']);
  });
  it('does not start before the first day there is', () => {
    expect(chartRange('2026-11-05', meta, 14)).toEqual(['2026-11-01', '2026-11-05']);
  });
  it('a day without numbers is there and says why, it is not 0', () => {
    const got = daysBetween([row('2026-12-17'), row('2026-12-19', { staffTotal: 0, late: 0, absent: 0, branchesClosed: 22 }), row('2026-12-20', { branchesMissing: 2 }), row('2026-12-21', { staffTotal: 0, branchesMissing: 22 })], '2026-12-17', '2026-12-21');
    expect(got.map((d) => [d.date.slice(8), d.late, d.why, d.partly])).toEqual([['17', 10, null, false], ['18', 0, 'chưa có', false], ['19', 0, 'nghỉ', false], ['20', 10, null, true], ['21', 0, 'chưa có', false]]);
  });
});
