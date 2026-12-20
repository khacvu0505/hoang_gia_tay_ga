// Quick choices beside the date pickers. They count back from the newest day with data (in daily use that is
// today or yesterday) and never reach before the first day with data, so a choice never lands on an empty range.
import dayjs, { type Dayjs } from 'dayjs';

type Bounds = { firstDate: string; lastDate: string };
export type RangePreset = { label: string; value: [Dayjs, Dayjs] };
export type DayPreset = { label: string; value: Dayjs };

export function rangePresets({ firstDate, lastDate }: Bounds): RangePreset[] {
  const first = dayjs(firstDate);
  const last = dayjs(lastDate);
  const lastMonth = last.subtract(1, 'month');
  const raw: [string, Dayjs, Dayjs][] = [
    ['Ngày mới nhất', last, last],
    ['3 ngày gần nhất', last.subtract(2, 'day'), last],
    ['7 ngày gần nhất', last.subtract(6, 'day'), last],
    ['14 ngày gần nhất', last.subtract(13, 'day'), last],
    ['30 ngày gần nhất', last.subtract(29, 'day'), last],
    ['Tháng này', last.startOf('month'), last],
    ['Tháng trước', lastMonth.startOf('month'), lastMonth.endOf('month').startOf('day')],
    ['Toàn bộ', first, last],
  ];
  return raw
    .filter(([, , end]) => !end.isBefore(first, 'day')) // no data at all in it → not offered
    .map(([label, start, end]) => ({ label, value: [start.isBefore(first, 'day') ? first : start, end] }));
}

/** `daysOff`: weekdays with no data (0 = Sunday); a choice landing on one is not offered. */
export function dayPresets({ firstDate, lastDate }: Bounds, daysOff: number[] = []): DayPreset[] {
  const first = dayjs(firstDate);
  const last = dayjs(lastDate);
  const raw: [string, Dayjs][] = [
    ['Mới nhất', last],
    ['1 ngày trước', last.subtract(1, 'day')],
    ['2 ngày trước', last.subtract(2, 'day')],
    ['1 tuần trước', last.subtract(1, 'week')],
    ['1 tháng trước', last.subtract(1, 'month')],
  ];
  return raw.filter(([, d]) => !d.isBefore(first, 'day') && !daysOff.includes(d.day())).map(([label, value]) => ({ label, value }));
}

/**
 * Start date of a new rule version: from the first day with data (recalculates everything), or from today / a
 * coming week or month. Dates before the open version's start are left out: the API refuses them.
 */
export function ruleStartPresets({ dataFrom, minStart, today }: { dataFrom: string | null; minStart: string | null; today: Dayjs }): DayPreset[] {
  const t = today.startOf('day');
  const raw: [string, Dayjs | null][] = [
    ['Từ ngày đầu có dữ liệu', dataFrom ? dayjs(dataFrom) : null],
    ['Hôm nay', t],
    ['Ngày mai', t.add(1, 'day')],
    ['Đầu tuần sau', t.add((8 - t.day()) % 7 || 7, 'day')], // next Monday (day(): 0 = Sunday)
    ['Đầu tháng sau', t.add(1, 'month').startOf('month')],
  ];
  return raw
    .filter((r): r is [string, Dayjs] => r[1] !== null && (!minStart || !r[1].isBefore(minStart, 'day')))
    .map(([label, value]) => ({ label, value }));
}
