// The month day by day as columns, with what each remaining day needs. Used by Tổng quan and Kinh doanh.
import dayjs from 'dayjs';
import { DayColumns } from '../charts/DayColumns';
import { vndExact } from './sales';
import { dm, type MonthView, weekday } from './view';

type Props = {
  view: MonthView;
  date: string;
  /** Days that are over but not in yet. */
  waiting: number;
  phone: boolean;
  /** Goes on in the box of a day. */
  also?: (day: string) => string | null;
  /** A day was pressed; `chosen` stands out. */
  onDay?: (day: string) => void;
  chosen?: string;
  /** No KPI, so nothing is needed. */
  noNeed?: boolean;
};
export function DaysOfMonth({ view, date, waiting, phone, also, onDay, chosen, noNeed }: Props) {
  const month = dayjs(date).month() + 1;
  const dayOf = (i: number) => dayjs(date).startOf('month').add(i, 'day').format('YYYY-MM-DD');
  const why = (i: number) => (i < view.perDay.length && view.gapsOn(dayOf(i)).waits ? 'chờ duyệt' : 'chưa có sổ');
  const partly = (i: number) => {
    const { noBook, waits } = view.gapsOn(dayOf(i));
    return noBook + waits > 0;
  };
  const weekend = (i: number) => {
    const d = dayjs(dayOf(i)).day();
    return d === 6 ? 'T7' : d === 0 ? 'CN' : null;
  };
  // Shared over every day after the newest one, also those that are over but not in yet: so it is said from which day on.
  const need = !noNeed && view.lack && view.perDay.length + waiting < view.inMonth ? view.need : null;
  const tip = (i: number) => {
    const day = dayOf(i);
    const v = view.perDay[i];
    const known = view.perDay.length;
    const { noBook, waits } = view.gapsOn(day);
    return (
      <>
        <span>
          {weekday(day)} {dm(day)}
        </span>
        <b>{i >= known + waiting ? 'chưa tới' : i >= known ? 'chưa có sổ thu' : v === null ? (waits ? 'chờ duyệt' : 'chưa có sổ thu') : vndExact(v)}</b>
        {i < known && v !== null && noBook + waits > 0 && !phone && <span>thiếu {noBook + waits} chi nhánh</span>}
        {i < known && also?.(day) && <span>{also(day)}</span>}
      </>
    );
  };
  return (
    <>
      <p className="ov-key">
        <span>Đơn vị: triệu đồng</span>
        {view.perDay.some((v, i) => v !== null && partly(i)) && <span>* thiếu sổ vài chi nhánh</span>}
        {need !== null && (
          <span className="need">
            từ {dm(dayOf(view.perDay.length))}, mỗi ngày cần <b>{vndExact(need)}</b>
          </span>
        )}
      </p>
      <DayColumns values={view.perDay} days={view.inMonth} month={month} waiting={waiting} need={need} why={why} partly={partly} weekend={weekend} tip={tip} onPick={onDay && ((i) => onDay(dayOf(i)))} chosen={chosen === undefined ? undefined : dayjs(chosen).date() - 1} label={`Doanh thu từng ngày trong tháng ${month}. Dùng phím mũi tên để xem từng ngày${onDay ? ', Enter để chọn' : ''}.`} />
    </>
  );
}
