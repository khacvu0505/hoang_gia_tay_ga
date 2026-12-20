import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { dayPresets, rangePresets, ruleStartPresets } from './datePresets';

const ymd = (p: { label: string; value: unknown }) =>
  [p.label, ...(Array.isArray(p.value) ? p.value : [p.value]).map((d) => (d as { format: (f: string) => string }).format('YYYY-MM-DD'))].join(' ');

describe('date presets (demo data: 07/12 → 21/12/2026)', () => {
  const bounds = { firstDate: '2026-12-07', lastDate: '2026-12-21' };

  it('ranges end on the newest day and start no earlier than the first day with data', () => {
    expect(rangePresets(bounds).map(ymd)).toEqual([
      'Ngày mới nhất 2026-12-21 2026-12-21',
      '3 ngày gần nhất 2026-12-19 2026-12-21',
      '7 ngày gần nhất 2026-12-15 2026-12-21',
      '14 ngày gần nhất 2026-12-08 2026-12-21',
      '30 ngày gần nhất 2026-12-07 2026-12-21', // clipped
      'Tháng này 2026-12-07 2026-12-21', // clipped
      // "Tháng trước" (November) has no data → not offered
      'Toàn bộ 2026-12-07 2026-12-21',
    ]);
  });

  it('single days count back from the newest day; days before the data are not offered', () => {
    expect(dayPresets(bounds).map(ymd)).toEqual([
      'Mới nhất 2026-12-21',
      '1 ngày trước 2026-12-20',
      '2 ngày trước 2026-12-19',
      '1 tuần trước 2026-12-14',
    ]);
  });

  it('a long history offers last month as a whole month', () => {
    const p = rangePresets({ firstDate: '2026-01-01', lastDate: '2026-03-10' }).find((x) => x.label === 'Tháng trước')!;
    expect(ymd(p)).toBe('Tháng trước 2026-02-01 2026-02-28');
  });
});

describe('rule start presets', () => {
  const today = dayjs('2026-12-20'); // a Sunday

  it('first data day, today, tomorrow, next Monday, first of next month', () => {
    expect(ruleStartPresets({ dataFrom: '2026-12-07', minStart: '2026-01-01', today }).map(ymd)).toEqual([
      'Từ ngày đầu có dữ liệu 2026-12-07',
      'Hôm nay 2026-12-20',
      'Ngày mai 2026-12-21',
      'Đầu tuần sau 2026-12-21',
      'Đầu tháng sau 2027-01-01',
    ]);
  });

  it('dates before the current version start are not offered (the API would refuse them)', () => {
    expect(ruleStartPresets({ dataFrom: '2026-12-07', minStart: '2026-12-15', today }).map((p) => p.label)).toEqual([
      'Hôm nay',
      'Ngày mai',
      'Đầu tuần sau',
      'Đầu tháng sau',
    ]);
  });

  it('next Monday from a Monday is a week later', () => {
    const p = ruleStartPresets({ dataFrom: null, minStart: null, today: dayjs('2026-12-21') }).find((x) => x.label === 'Đầu tuần sau')!;
    expect(ymd(p)).toBe('Đầu tuần sau 2026-12-28');
  });
});

describe('dayPresets with days off', () => {
  it('drops a choice that lands on a day off (Monday 21/12 → "1 ngày trước" is Sunday)', () => {
    const labels = (off: number[]) => dayPresets({ firstDate: '2026-12-07', lastDate: '2026-12-21' }, off).map((p) => p.label);
    expect(labels([])).toContain('1 ngày trước');
    expect(labels([0])).not.toContain('1 ngày trước');
    expect(labels([0])).toContain('2 ngày trước');
  });
});
