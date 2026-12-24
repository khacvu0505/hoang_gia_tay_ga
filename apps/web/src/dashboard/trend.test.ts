import { describe, expect, it } from 'vitest';
import { trendPoints } from './trend';

// Mon 07/12 – Sun 13/12 (7 days, shops open every day), then Mon 14/12 – Wed 16/12 (3 days).
const days = [
  ...['07', '08', '09', '10', '11', '12', '13'].map((d) => ({ date: `2026-12-${d}`, late: 12, absent: 3 })),
  ...['14', '15', '16'].map((d) => ({ date: `2026-12-${d}`, late: 15, absent: 2 })),
];

describe('trendPoints', () => {
  it('day view: one point per day', () => {
    expect(trendPoints(days, 'day')[0]).toEqual({ label: '07/12', date: days[0].date, late: 12, absent: 3, days: 1 });
  });
  it('week view: average per day with data, short week marked, totals kept for the tooltip', () => {
    const w = trendPoints(days, 'week');
    expect(w).toEqual([
      { label: 'Tuần 07/12', late: 12, absent: 3, days: 7, lateTotal: 84, absentTotal: 21 },
      { label: 'Tuần 14/12 (3 ngày)', late: 15, absent: 2, days: 3, lateTotal: 45, absentTotal: 6 },
    ]);
  });
  it('a short week no longer looks like a drop (total 45 < 84, but per day 15 > 12)', () => {
    const [a, b] = trendPoints(days, 'week');
    expect(b.late).toBeGreaterThan(a.late);
  });
});

describe('week view needs 2 weeks with data', () => {
  it('14/12 – 16/12 has only one week of data', () => {
    const lastWeek = days.filter((d) => d.date >= '2026-12-14');
    expect(trendPoints(lastWeek, 'week')).toHaveLength(1);
  });
});
