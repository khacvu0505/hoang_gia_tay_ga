// The chart under an answer. Which one: the AI. What is in it: our own data, sent apart from the text.
import { LateAbsent } from '../charts/LateAbsent';
import { PairBars } from '../charts/PairBars';
import { STATUS_COLOR } from '../charts/palette';
import { trendPoints } from '../dashboard/trend';
import type { PageKey } from '../App';
import { BarTip, barName } from '../sales/barText';
import { dm, weekday } from '../sales/view';
import type { Chart, People } from './assistant';

type Open = { page: (page: PageKey, query?: string) => void; person: (id: number) => void };

export function ChatChart({ chart, people, open }: { chart: Chart; people: People; open: Open }) {
  return (
    <figure className="hg-chat-fig">
      <figcaption>
        <b>{chart.title}</b>
        <span className="hg-lb">{chart.about}</span>
      </figcaption>
      {chart.kind === 'list' ? <Bars chart={chart} people={people} open={open} /> : chart.kind === 'periods' ? <Periods chart={chart} /> : <Days chart={chart} open={open} />}
    </figure>
  );
}

function Bars({ chart, people, open }: { chart: Extract<Chart, { kind: 'list' }>; people: People; open: Open }) {
  const most = Math.max(...chart.rows.map((r) => r.value));
  const sign = { up: '▲ ', down: '▼ ', plain: '' }[chart.tone];
  return (
    <ul className={`hg-chat-bars ${chart.tone}`}>
      {chart.rows.map((r) => {
        const who = chart.of === 'staff' ? people[r.code] : undefined;
        const known = chart.of === 'branch' || who;
        return (
          <li key={r.code}>
            <button type="button" className="hg-b" disabled={!known} title={chart.of === 'branch' ? 'Xem chi nhánh' : 'Xem lịch sử chấm công'} onClick={() => (who ? open.person(who.id) : open.page('sales', `branch=${encodeURIComponent(r.code)}`))}>
              <span className="nm">
                {chart.of === 'staff' ? (who?.name ?? r.code) : r.label}
                {chart.of === 'staff' && <small>{r.label}</small>}
              </span>
              <i aria-hidden>
                <i style={{ width: `${most > 0 ? Math.max(2, (r.value / most) * 100) : 0}%` }} />
              </i>
              <span className="hg-n">
                {sign}
                {r.text}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Periods({ chart }: { chart: Extract<Chart, { kind: 'periods' }> }) {
  return (
    <>
      <PairBars pairs={chart.bars} name={(i, w) => barName(chart.period, chart.bars[i], chart.to, w)} tip={(i) => <BarTip b={chart.bars[i]} year={chart.to.slice(0, 4)} />} label={`${chart.title}. Dùng phím mũi tên để xem từng cột.`} />
      <div className="hg-lg">
        <span><i className="hg-sq" />Kỳ này</span>
        <span><i className="hg-sq o" />Kỳ trước</span>
      </div>
    </>
  );
}

function Days({ chart, open }: { chart: Extract<Chart, { kind: 'days' }>; open: Open }) {
  const points = trendPoints(chart.days, 'day');
  const tip = (i: number) => (
    <>
      <div className="r">
        <b>{`${weekday(chart.days[i].date)} ${dm(chart.days[i].date)}`}</b>
      </div>
      <div className="r">
        <span><i className="k" style={{ background: STATUS_COLOR.late }} />trễ <b>{points[i].late}</b></span>
        <span><i className="k" style={{ background: STATUS_COLOR.absent }} />vắng <b>{points[i].absent}</b></span>
      </div>
    </>
  );
  return (
    <>
      <LateAbsent points={points} grain="day" selected={-1} tip={tip} />
      <div className="hg-lg">
        <span><i className="hg-key" style={{ background: STATUS_COLOR.late }} />Trễ</span>
        <span><i className="hg-key" style={{ background: STATUS_COLOR.absent }} />Vắng</span>
        <button type="button" className="hg-b hg-lk" onClick={() => open.page('attendance', `date=${chart.days.at(-1)!.date}`)}>
          Xem ngày mới nhất ›
        </button>
      </div>
    </>
  );
}
