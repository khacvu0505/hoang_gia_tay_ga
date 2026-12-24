// The main block of Kinh doanh: this month's revenue, the days as one line, what each remaining day needs, and the conclusion in words.
import type { ReactNode } from 'react';
import dayjs from 'dayjs';
import { MonthWave } from '../charts/MonthWave';
import { Change, TickBar } from '../look/Look';
import { useCountUp, useTween } from '../look/motion';
import type { useCompare } from './compare';
import { MonthBefore } from './MonthBefore';
import { money, moneyParts, paceOn, paceStatus, pct1, vndExact } from './sales';
import { againstLastWeek, dm, gapsShort, story, weekday, WEEKDAY_SHORT, type MonthView } from './view';

/** Big number with a small unit. */
export function Money({ v, unitOf }: { v: number; unitOf?: number }) {
  // While it counts up the unit is already the last one: "0,31 tỷ", never "310 tr" that turns into tỷ.
  const unit = moneyParts(unitOf ?? v)[1];
  const amount = unit === 'tỷ' ? (v / 1e9).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (v / 1e6).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <>
      {amount}
      <small>{unit}</small>
    </>
  );
}

export function Story({ view, who, date }: { view: MonthView; who: string; date: string }) {
  const inTime = paceStatus(view.revenue / (view.target || 1), paceOn(date)) === 'ahead';
  return <>{story(view, who, inTime).map((p, i) => (p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}</>;
}

export function MonthPanel({ view, compare, codes, date, brand, onSlow }: { view: MonthView; compare: ReturnType<typeof useCompare>; codes: string[]; date: string; brand: string | null; onSlow: () => void }) {
  const month = dayjs(date).month() + 1;
  const n = useTween({ v: [view.revenue, view.target, view.need ?? view.lack] });
  const k = useCountUp();
  const [revenue, target, need] = n.v as number[];
  const phone = window.innerWidth < 768;

  const tip = (i: number): ReactNode => {
    const day = dayjs(date).startOf('month').add(i, 'day').format('YYYY-MM-DD');
    const name = `${weekday(day)} ${dm(day)}`;
    if (i >= view.perDay.length) {
      return (
        <>
          <div className="r">
            <b>{name}</b>
          </div>
          <div className="r">Chưa tới{view.need !== null && <span>cần <b>{money(view.need)}</b></span>}</div>
        </>
      );
    }
    const v = view.perDay[i];
    const { noBook, waits } = view.gapsOn(day);
    const gaps = gapsShort(noBook, waits);
    const week = againstLastWeek(codes, view.known, day);
    return (
      <>
        <div className="r">
          <b>
            {name}
            {gaps && !phone && `, ${gaps}`}
          </b>
          {week && <Change share={week.change} />}
        </div>
        <div className="r">
          <span>
            <i className="k" />
            <b>{v === null ? (waits ? 'chờ duyệt' : 'chưa có sổ thu') : money(v)}</b>
          </span>
          {week && (
            <span>
              <i className="k" style={{ background: 'var(--old)' }} />
              {WEEKDAY_SHORT[dayjs(day).day()]} tuần trước <b>{money(week.before)}</b>
            </span>
          )}
        </div>
      </>
    );
  };

  return (
    <section className="hg-panel">
      <div className="hg-top">
        <div>
          <p className="hg-lb">Doanh thu tháng {month}</p>
          <div className="hg-n hg-big" title={vndExact(view.revenue)}>
            <Money v={revenue * k} unitOf={revenue} />
          </div>
          <p className="hg-lb hg-kp">
            <TickBar share={revenue / (target || 1)} />
            {pct1(revenue / (target || 1))} của KPI {money(target)}
          </p>
          <MonthBefore data={compare} codes={codes} />
        </div>
        <p className="hg-say">
          <Story view={view} who={brand ?? `Tháng ${month}`} date={date} />{' '}
          {view.behind + view.near > 0 && (
            <button type="button" className="hg-b hg-lk" onClick={onSlow}>
              Xem chi nhánh chậm
            </button>
          )}
        </p>
        <div className="hg-need">
          {view.lack === 0 ? (
            <p className="hg-lb">Đã đạt KPI tháng</p>
          ) : (
            <>
              <p className="hg-lb">
                {view.need === null ? (
                  'Hết tháng còn thiếu'
                ) : (
                  <>
                    Còn {view.left} ngày,
                    <br /> mỗi ngày cần
                  </>
                )}
              </p>
              <span className="hg-n" title={vndExact(view.need ?? view.lack)}>
                <Money v={need} />
              </span>
            </>
          )}
        </div>
      </div>
      <MonthWave
        values={view.perDay}
        days={view.inMonth}
        month={month}
        need={view.lack ? view.need : null}
        size={phone ? { height: 206, top: 76 } : { height: 174, top: 38 }}
        note={gapsShort(view.noBook.length, view.waits.length) ?? undefined}
        tip={tip}
        label={`Doanh thu từng ngày trong tháng ${month}. Dùng phím mũi tên để xem từng ngày.`}
      />
    </section>
  );
}
