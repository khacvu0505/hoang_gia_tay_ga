// The top of a branch when a person chose days: revenue, average, visits, and what is missing.
import { Change } from '../../look/Look';
import { dayLines, spanName, visitsOf } from '../branch';
import { compareLines, gapWords } from '../compare';
import { Money } from '../Money';
import { money, vndExact } from '../sales';
import { dm } from '../view';
import type { Shown } from './types';

const MOST_DAYS_NAMED = 10;
/** The days a person chose. No KPI here: that is for a whole month. */
export function RangeTop({ data }: { data: Shown }) {
  const lines = dayLines(data, data.to, data.from);
  const there = lines.filter((l) => l.revenue !== null);
  const missing = lines.filter((l) => l.state === 'no-book').reverse();
  const revenue = there.reduce((a, l) => a + l.revenue!, 0);
  const waiting = lines.reduce((a, l) => a + l.waiting, 0);
  const visits = visitsOf(data.days);
  const [before, lastYear] = compareLines(data.compare);
  const one = lines.length === 1;
  const words = one ? { these: 'ngày này', both: 'hai ngày' } : { these: 'kỳ này', both: 'hai kỳ' };
  return (
    <section className="hg-panel" style={{ paddingBottom: 20 }}>
      <div className="hg-top">
        <div>
          <p className="hg-lb">Doanh thu {spanName([data.from, data.to])}</p>
          <div className="hg-n hg-big" title={there.length ? vndExact(revenue) : undefined}>
            {there.length ? <Money v={revenue} /> : '–'}
          </div>
          <Against line={before} name={one ? 'ngày trước đó' : `${lines.length} ngày trước đó`} words={words} />
          <Against line={lastYear} name={one ? 'cùng ngày năm trước' : 'cùng kỳ năm trước'} words={words} />
        </div>
        <div>
          <p className="hg-say">
            {there.length === 0 && 'Chưa có doanh thu được duyệt. '}
            {there.length > 0 && !one && (
              <>
                {there.length} ngày có doanh thu, trung bình mỗi ngày <b>{money(revenue / there.length)}</b>.{' '}
              </>
            )}
            {there.length > 0 && visits !== null && (
              <>
                Có <b>{visits.toLocaleString('vi-VN')}</b> lượt khách.{' '}
              </>
            )}
            {waiting > 0 && (
              <>
                Còn <b>{vndExact(waiting)}</b> chờ duyệt, chưa tính vào đây.{' '}
              </>
            )}
            {missing.length > 0 && (one ? 'Ngày này chưa có sổ thu.' : `Chưa có sổ thu ${missing.length} ngày${missing.length <= MOST_DAYS_NAMED ? `: ${missing.map((l) => dm(l.date)).join(', ')}` : ''}.`)}
          </p>
        </div>
      </div>
    </section>
  );
}

function Against({ line, name, words = { these: 'tháng này', both: 'hai tháng' } }: { line: ReturnType<typeof compareLines>[number] | undefined; name: string; words?: { these: string; both: string } }) {
  if (!line || line.now === null || line.before === null) return <p className="hg-lb hg-mb" style={{ minHeight: 0 }}>Chưa đủ sổ thu để so với {name}.</p>;
  return (
    <div className="hg-lb hg-mb" title={`Chỉ tính những ngày có sổ thu ở cả ${words.both}.`}>
      <p>
        <b className="hg-n">
          <Change share={line.change} />
        </b>{' '}
        so với {name}
      </p>
      <p>
        {line.datesBefore} thu <b title={vndExact(line.before)}>{money(line.before)}</b>, {gapWords(line.now, line.before, words)}
      </p>
      {line.matched < line.days && (
        <p>
          So trên {line.matched}/{line.days} ngày có sổ ở cả {words.both}
        </p>
      )}
    </div>
  );
}
