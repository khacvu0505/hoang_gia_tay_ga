// The words of the "this period next to the one before" columns: under a column, and in the box above it. Used by Kinh doanh and by Trợ lý AI.
import dayjs from 'dayjs';
import { Change } from '../look/Look';
import { range, type Bar, type PeriodKey } from './compare';
import { vndExact } from './sales';
import { dm, weekday, WEEKDAY_SHORT } from './view';

export type FilledBar = Bar & { now: number; before: number };

/** `to`: last day of the period; `w`: how wide the column is. */
export function barName(key: PeriodKey, b: Bar, to: string, w: number): string {
  if (key === 'month') return range(b.from, b.to, to.slice(0, 4));
  if (key === 'quarter' || key === 'year') return `${w < 44 ? '' : 'Th'}${dayjs(b.to).month() + 1}${key === 'quarter' && w > 80 && b.to === to && !dayjs(b.to).isSame(dayjs(b.to).endOf('month'), 'day') ? ` (đến ${dayjs(b.to).date()})` : ''}`;
  return `${WEEKDAY_SHORT[dayjs(b.to).day()]}${w < 62 ? '' : ` ${dm(b.to)}`}`;
}

export function BarTip({ b, year }: { b: FilledBar; year: string }) {
  return (
    <>
      <div className="r">
        <b>{b.from === b.to ? `${weekday(b.to)} ${dm(b.to)}` : range(b.from, b.to, year)}</b>
        <Change share={b.before > 0 ? b.now / b.before - 1 : null} />
      </div>
      <div className="r">
        <span>
          <i className="k" />
          <b>{vndExact(b.now)}</b>
        </span>
        <span>
          <i className="k" style={{ background: 'var(--old)' }} />
          {b.from === b.to ? `${WEEKDAY_SHORT[dayjs(b.beforeTo).day()]} ${range(b.beforeTo, b.beforeTo, year)}` : range(b.beforeFrom, b.beforeTo, year)} <b>{vndExact(b.before)}</b>
        </span>
      </div>
    </>
  );
}
