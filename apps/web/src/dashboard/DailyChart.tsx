// "Trễ và vắng mỗi ngày": the newest 14 or 30 days. Whole months are in Bảng công tháng.
import { TwoCounts } from '../charts/TwoCounts';
import { STATUS_COLOR } from '../charts/palette';
import { Seg } from '../look/Look';
import { dm, weekday } from '../sales/view';
import { daysBetween } from './dailyCounts';
import type { LoadedRange } from './useDay';

export type Span = '14' | '30';
type Props = { got: LoadedRange; date: string; span: Span; /** null = there are no more than 14 days yet */ onSpan: ((s: Span) => void) | null; waits: boolean; onDay: (date: string) => void };

export function DailyChart({ got, date, span, onSpan, waits, onDay }: Props) {
  const days = daysBetween(got.rows, got.from, got.to);
  const partly = days.some((d) => d.partly);
  const tip = (i: number) => {
    const d = days[i];
    return (
      <>
        <div className="r">
          <b>{weekday(d.date)} {dm(d.date)}</b>
        </div>
        {d.why ? (
          <div className="r">{d.why === 'nghỉ' ? 'cả công ty nghỉ' : 'chưa có chấm công'}</div>
        ) : (
          <div className="r">
            <span><i className="k" style={{ background: STATUS_COLOR.late }} />trễ <b>{d.late}</b></span>
            <span><i className="k" style={{ background: STATUS_COLOR.absent }} />vắng <b>{d.absent}</b></span>
          </div>
        )}
        {d.partly && <div className="r">có chi nhánh chưa gửi</div>}
      </>
    );
  };
  return (
    <section className={waits ? 'hg-card hg-old' : 'hg-card'} aria-busy={waits}>
      <div className="cc-head">
        <div>
          <h2 className="hg-h">Trễ và vắng mỗi ngày</h2>
          <p className="hg-lb">Đang xem <b>{weekday(date)} {dm(date)}</b>. Bấm ngày khác để đổi.{partly && ' * Có chi nhánh chưa gửi.'}</p>
        </div>
        {onSpan && <Seg label="Số ngày" value={span} onChange={onSpan} options={[{ value: '14', label: '14 ngày' }, { value: '30', label: '30 ngày' }]} />}
      </div>
      <TwoCounts days={days} chosen={days.findIndex((d) => d.date === date)} tip={tip} onPick={(i) => onDay(days[i].date)} />
    </section>
  );
}
