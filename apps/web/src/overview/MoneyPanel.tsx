// The money of Tổng quan: this month against its KPI and the newest day; the days of the month come as `children`.
import type { ReactNode } from 'react';
import dayjs from 'dayjs';
import { useCountUp } from '../look/motion';
import { PaceBar, PaceLine } from '../sales/AgainstKpi';
import type { useCompare } from '../sales/compare';
import { MonthBefore } from '../sales/MonthBefore';
import { Money } from '../sales/Money';
import type { Pace } from '../sales/pace';
import { vndExact } from '../sales/sales';
import { dm, type MonthView, weekday } from '../sales/view';

type Props = { view: MonthView; pace: Pace | null; compare: ReturnType<typeof useCompare>; codes: string[]; date: string; children?: ReactNode };
export function MoneyPanel({ view, pace, compare, codes, date, children }: Props) {
  const k = useCountUp();
  const day = view.perDay.at(-1);
  const lacking = view.noBook.length + view.waits.length;
  return (
    <section className="hg-panel ov-money">
      <div className="ov-top">
        <div>
          <p className="hg-lb">Doanh thu tháng {dayjs(date).month() + 1}</p>
          <div className="hg-n hg-big" title={vndExact(view.revenue)}>
            <Money v={view.revenue * k} unitOf={view.revenue} />
          </div>
        </div>
        <div className="ov-day">
          <p className="hg-lb">
            {weekday(date)} {dm(date)}
          </p>
          <span className="hg-n">{day == null ? '–' : <Money v={day} />}</span>
          {lacking > 0 && <p className="hg-lb">mới có {codes.length - lacking}/{codes.length} sổ thu</p>}
        </div>
      </div>
      <PaceLine pace={pace} />
      <PaceBar view={view} pace={pace} date={date}>
        <MonthBefore data={compare} codes={codes} />
      </PaceBar>
      {children}
    </section>
  );
}
