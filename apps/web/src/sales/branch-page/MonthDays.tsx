// "Theo ngày" of a branch: the columns. A press chooses a day, the button below opens its hóa đơn; the table is there for who wants it.
import { useState } from 'react';
import { Button } from 'antd';
import { companyClosedReason } from '../../closures/closures';
import { useClosures } from '../../closures/useClosures';
import { useMedia } from '../../look/screen';
import { dayLines } from '../branch';
import { DaysOfMonth } from '../DaysOfMonth';
import { targetFor, useKpiStore } from '../kpiTargets';
import { missingDays, vnToday } from '../pace';
import { branchMonth, vndExact, SALES_FIRST_MONTH, type SalesBranch } from '../sales';
import { dm, monthView } from '../view';
import { DayTable } from './DayTable';
import type { ShownMonth } from './types';

type Props = { branch: SalesBranch; data: ShownMonth; day: string; onDay: (d: string) => void; onBills: (d: string) => void };
export function MonthDays({ branch, data, day, onDay, onBills }: Props) {
  const { to, month, days } = data;
  const [table, setTable] = useState(false);
  const closures = useClosures();
  const phone = useMedia('(max-width: 767px)');
  const target = targetFor(useKpiStore(), branch.code, month);
  const view = monthView(branchMonth([branch], days, to, { [branch.code]: target }), days, to);
  const lines = dayLines(data, to);
  const before = new Map(lines.map((l) => [l.date, l.before]));
  const waiting = month === data.lastDate.slice(0, 7) ? missingDays(to, vnToday(), (d) => companyClosedReason(closures, d) !== null).filter((d) => d.slice(0, 7) === month).length : 0;
  const also = (d: string) => {
    const b = before.get(d) ?? null;
    return b === null ? null : `tháng trước ${vndExact(b)}`;
  };
  return (
    <>
      <DaysOfMonth view={view} date={to} waiting={waiting} phone={phone} also={also} onDay={onDay} chosen={day} noNeed={month < SALES_FIRST_MONTH} />
      <div className="sl-act">
        <Button onClick={() => onBills(day)}>Xem hóa đơn ngày {dm(day)}</Button>
        <button type="button" className="hg-b hg-lk" aria-expanded={table} onClick={() => setTable(!table)}>
          {table ? 'Đóng bảng' : 'Xem bảng từng ngày'}
        </button>
      </div>
      {table && <DayTable lines={lines} onDay={onBills} whole />}
    </>
  );
}
