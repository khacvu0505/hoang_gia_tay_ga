// The chosen days as columns next to as many days before them, and the table of those days.
import type { ReactNode } from 'react';
import dayjs from 'dayjs';
import { PairBars } from '../../charts/PairBars';
import { Change } from '../../look/Look';
import { columnsOf, dayLines, spanName } from '../branch';
import { range } from '../compare';
import { vndExact, type SalesBranch } from '../sales';
import { dm } from '../view';
import { DayTable } from './DayTable';
import type { Shown } from './types';

/** Chosen days next to as many days before them, in at most 12 columns. */
export function RangeDays({ branch, data, onDay }: { branch: SalesBranch; data: Shown; onDay: (d: string) => void }) {
  const lines = dayLines(data, data.to, data.from);
  const columns = columnsOf(lines);
  const year = data.to.slice(0, 4);
  const back = (d: string) => dayjs(d).subtract(lines.length, 'day').format('YYYY-MM-DD');
  const tip = (i: number): ReactNode => {
    const c = columns[i];
    return (
      <>
        <div className="r">
          <b>{range(c.from, c.to, year)}</b>
          <Change share={c.before === null ? null : c.now / c.before - 1} />
        </div>
        <div className="r">
          <b>{c.total === null ? 'chưa có doanh thu' : vndExact(c.now)}</b>
          <span>{c.before === null ? 'chưa đủ số liệu kỳ trước' : `${range(back(c.from), back(c.to), year)} thu ${vndExact(c.before)}`}</span>
        </div>
      </>
    );
  };
  return (
    <div className="hg-split">
      {columns.length > 1 && lines.some((l) => l.revenue !== null) && (
        <div>
          <div className="hg-lg" style={{ margin: '0 0 4px' }}>
            <span>
              <i className="hg-sq" />
              Ngày đã chọn
            </span>
            {columns.some((c) => c.before !== null) && (
              <span>
                <i className="hg-sq o" />
                {lines.length} ngày trước đó
              </span>
            )}
          </div>
          <PairBars pairs={columns.map((c) => ({ now: c.now, before: c.before ?? 0 }))} name={(i, w) => (w < 34 && i % 2 ? '' : dm(columns[i].from))} tip={tip} label={`Doanh thu của ${branch.name} ${spanName([data.from, data.to])}. Dùng phím mũi tên để xem từng cột.`} />
        </div>
      )}
      <DayTable lines={lines} onDay={onDay} />
    </div>
  );
}
