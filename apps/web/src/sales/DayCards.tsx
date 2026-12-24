// Three cards under the month, each with the small picture that fits its number: the newest day, its visits, how many branches are behind.
import dayjs from 'dayjs';
import { Change } from '../look/Look';
import { useTween, useWidth } from '../look/motion';
import { Money } from './MonthPanel';
import { vndExact, type BranchMonth } from './sales';
import { bookGaps, dm, weekdayIn, type MonthView } from './view';

const vn = (n: number) => Math.round(n).toLocaleString('vi-VN');
/** Today in Vietnam, whatever the computer is set to. */
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export function DayCards({ view, shops, date, onSlow }: { view: MonthView; shops: BranchMonth[]; date: string; onSlow: () => void }) {
  const day = view.perDay.at(-1) ?? null;
  const visits = view.visits.at(-1) ?? null;
  const n = useTween({ v: [day ?? 0, visits ?? 0, view.behind + view.near] });
  const known = view.visits.filter((v): v is number => v !== null);
  const isYesterday = dayjs(date).add(1, 'day').format('YYYY-MM-DD') === vnToday();
  const gaps = bookGaps(view.noBook.map((s) => s.name), view.waits.map((s) => s.name), date);
  const waiting = shops.reduce((a, s) => a + s.waitingDay, 0);
  return (
    <div className="hg-cards">
      <div className="hg-card hg-day">
        <div>
          <p className="hg-lb">
            Doanh thu {isYesterday ? 'hôm qua, ' : ''}
            {dm(date)}
          </p>
          <span className="hg-n" title={day === null ? undefined : vndExact(day)}>
            {day === null ? '–' : <Money v={n.v[0]!} />}
          </span>
          <p className="hg-lb hg-foot">
            {view.lastWeek && (
              <>
                <Change share={view.lastWeek.change} /> so với {weekdayIn(date)} trước.
                <br />
              </>
            )}
            {!gaps.length && (
              <>
                Đã đủ sổ thu.
                <br />
              </>
            )}
            {waiting > 0 && <>Chờ duyệt thêm {(waiting / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr.</>}
          </p>
        </div>
        <div>
          <p className="hg-lb" style={{ textAlign: 'right' }}>
            5 {weekdayIn(date)} gần nhất
          </p>
          <FiveWeeks weeks={view.weeks} />
        </div>
        {gaps.length > 0 && (
          // Over the whole width: beside the columns the names would squeeze them.
          <p className="hg-lb" style={{ gridColumn: '1 / -1' }}>
            {gaps.map((g) => (
              <span key={g} style={{ display: 'block' }}>
                {g}.
              </span>
            ))}
          </p>
        )}
      </div>
      <div className="hg-card">
        <p className="hg-lb">Số lượt khách {isYesterday ? 'hôm qua' : dm(date)}</p>
        <span className="hg-n">{visits === null ? '–' : <>{vn(n.v[1]!)}<small>lượt</small></>}</span>
        <VisitLine values={view.visits} />
        {known.length > 0 && <p className="hg-lb hg-foot">Tháng này thường {vn(known.reduce((a, b) => a + b, 0) / known.length)} lượt mỗi ngày.</p>}
      </div>
      <button type="button" className="hg-b hg-card hg-tap" onClick={onSlow}>
        <span className="hg-lb">Chi nhánh đang chậm</span>
        <span className="hg-n">
          {vn(n.v[2]!)}
          <small>/ {shops.length}</small>
        </span>
        <BranchTicks shops={shops} />
        <span className="hg-lb hg-foot">
          {[view.behind ? `${view.behind} nơi chậm nhiều` : '', view.near ? `${view.near} nơi hơi chậm` : ''].filter(Boolean).join(', ') || 'Mọi nơi đều kịp'}
        </span>
      </button>
    </div>
  );
}

const weekValue = (w: MonthView['weeks'][number]) => (w.value !== null ? vndExact(w.value) : w.waits ? 'chờ duyệt' : 'chưa có sổ thu');
/** Five columns, the last one is the day itself. */
function FiveWeeks({ weeks }: { weeks: MonthView['weeks'] }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const t = useTween({ v: weeks.map((w) => w.value ?? 0) });
  const top = Math.max(...(t.v as number[]), 1);
  const s = W / weeks.length;
  const bw = Math.min(38, s * 0.62);
  return (
    <div ref={ref} className="hg-plot" style={{ height: 88 }}>
      {W > 0 && (
        <svg height="88" role="img" aria-label={weeks.map((w) => `${dm(w.date)}: ${weekValue(w)}`).join(', ')}>
          {weeks.map((w, i) => {
            const h = (58 * t.v[i]!) / top;
            const x = s * (i + 0.5);
            const last = i === weeks.length - 1;
            return (
              <g key={i}>
                <title>{`${dm(w.date)}: ${weekValue(w)}`}</title>
                <rect className="gw" style={{ '--i': i * 2 } as React.CSSProperties} rx="2" x={x - bw / 2} width={bw} y={66 - h} height={h} fill={`var(--${last ? 'col' : 'old'})`} />
                <text className={last ? 'hot late' : 'late'} x={x} y="83" textAnchor="middle">
                  {w.value === null ? '–' : dm(w.date)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

function VisitLine({ values }: { values: (number | null)[] }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const t = useTween({ v: values });
  const known = t.v.filter((v): v is number => v !== null);
  const [lo, hi] = [Math.min(...known), Math.max(...known)];
  const x = (i: number) => 3 + ((W - 10) * i) / Math.max(1, values.length - 1);
  const y = (v: number) => 46 - (38 * (v - lo)) / (hi - lo || 1);
  const last = values.findLastIndex((v) => v !== null);
  const d = t.v.map((v, i) => (v === null ? '' : `${i === 0 || t.v[i - 1] === null ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join('');
  return (
    <div ref={ref} className="hg-plot" style={{ height: 52 }}>
      {W > 0 && last >= 0 && (
        <svg height="52" aria-hidden>
          <path className="dw" pathLength="1" d={d} fill="none" stroke="var(--ink2)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
          <circle className="late" cx={x(last)} cy={y(t.v[last] ?? lo)} r="4" fill="var(--acc)" />
        </svg>
      )}
    </div>
  );
}

const tick = (x: number, y0: number, h: number, w: number) => `M${x - w / 2} ${y0}l${h * 0.16} ${-h}h${w}l${-h * 0.16} ${h}z`;
/** One mark per branch, slowest first: tall = call now, middle = a little slow, short = in time. */
function BranchTicks({ shops }: { shops: BranchMonth[] }) {
  const [ref, W] = useWidth<HTMLSpanElement>();
  const s = Math.min(W / Math.max(1, shops.length), 24);
  const look = { behind: [34, 'ink'], near: [25, 'ink2'], ahead: [14, 'dim'] } as const;
  return (
    <span ref={ref} style={{ display: 'block', height: 34, marginTop: 12 }}>
      {W > 0 && (
        <svg width="100%" height="34" aria-hidden style={{ display: 'block' }}>
          {[...shops]
            .sort((a, b) => a.reached - b.reached)
            .map((b, i) => (
              <path key={b.code} className="gw" style={{ '--i': i } as React.CSSProperties} d={tick(s * (i + 0.5) - 2, 34, look[b.status][0], Math.min(6, s * 0.5))} fill={`var(--${look[b.status][1]})`} />
            ))}
        </svg>
      )}
    </span>
  );
}
