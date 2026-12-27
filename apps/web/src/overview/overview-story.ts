// The sentence on top of Tổng quan: is the month in time. Pure words.
import dayjs from 'dayjs';
import type { Pace } from '../sales/pace';
import { dm } from '../sales/view';

/** The conclusion of the page: "Doanh thu đến 22/12 kịp KPI." null = nothing can be said yet. */
export function salesLine(pace: Pace | null, date: string, left: number): string | null {
  if (!pace) return null;
  if (pace.kind === 'reached') return `Tháng ${dayjs(date).month() + 1} đã đạt KPI.`;
  if (pace.kind !== 'under') return `Doanh thu đến ${dm(date)} kịp KPI.`;
  return left ? `Doanh thu đến ${dm(date)} đang chậm so với KPI.` : `Tháng ${dayjs(date).month() + 1} không đạt KPI.`;
}
