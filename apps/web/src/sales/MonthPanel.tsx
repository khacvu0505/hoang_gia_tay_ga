// The main block of Kinh doanh: this month against its KPI, and beside it the newest day.
import dayjs from 'dayjs';
import { Change } from '../look/Look';
import { useCountUp, useTween } from '../look/motion';
import { PaceBar, PaceLine } from './AgainstKpi';
import type { useCompare } from './compare';
import { MonthBefore } from './MonthBefore';
import { Money } from './Money';
import { againstPace, vnToday } from './pace';
import { vndExact } from './sales';
import { dm, type MonthView, weekdayIn } from './view';

const vn = (n: number) => Math.round(n).toLocaleString('vi-VN');

export function MonthPanel({ view, compare, codes, date }: { view: MonthView; compare: ReturnType<typeof useCompare>; codes: string[]; date: string }) {
  const n = useTween({ v: [view.revenue] });
  const k = useCountUp();
  const pace = againstPace(view, date);
  const day = view.perDay.at(-1) ?? null;
  const visits = view.visits.at(-1) ?? null;
  const known = view.visits.filter((v): v is number => v !== null);
  const lacking = view.noBook.length + view.waits.length;
  const revenue = n.v[0] as number;
  const yesterday = dayjs(date).add(1, 'day').format('YYYY-MM-DD') === vnToday();
  const when = yesterday ? `hôm qua, ${dm(date)}` : dm(date);
  return (
    <section className="hg-panel sl-month">
      <div className="sl-top">
        <div>
          <p className="hg-lb">Doanh thu tháng {dayjs(date).month() + 1}</p>
          <div className="hg-n hg-big" title={vndExact(view.revenue)}>
            <Money v={revenue * k} unitOf={revenue} />
          </div>
          <PaceLine pace={pace} />
        </div>
        <div className="sl-facts">
          <div>
            <p className="hg-lb">Doanh thu {when}</p>
            <span className="hg-n" title={day === null ? undefined : vndExact(day)}>
              {day === null ? '–' : <Money v={day} />}
            </span>
            {view.lastWeek && (
              <p className="hg-lb">
                <Change share={view.lastWeek.change} /> so với {weekdayIn(date)} trước
              </p>
            )}
            {lacking > 0 && <p className="hg-lb">mới có {codes.length - lacking}/{codes.length} sổ thu</p>}
          </div>
          <div>
            <p className="hg-lb">Lượt khách {dm(date)}</p>
            <span className="hg-n">{visits === null ? '–' : vn(visits)}</span>
            {known.length > 1 && <p className="hg-lb">mọi ngày khoảng {vn(known.reduce((a, b) => a + b, 0) / known.length)}</p>}
          </div>
        </div>
      </div>
      <PaceBar view={view} pace={pace} date={date}>
        <MonthBefore data={compare} codes={codes} oneLine />
      </PaceBar>
    </section>
  );
}
