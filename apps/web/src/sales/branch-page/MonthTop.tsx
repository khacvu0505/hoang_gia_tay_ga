// The top of a branch: its month against the KPI, what a day brings and has to bring, and the message to send.
import dayjs from 'dayjs';
import { go } from '../../App';
import { mayOpen, useMe } from '../../auth/auth';
import { PaceBar, PaceLine } from '../AgainstKpi';
import { branchQuery, monthName, visitsOf } from '../branch';
import { targetFor, useKpiStore } from '../kpiTargets';
import { Money } from '../Money';
import { againstPace } from '../pace';
import { branchMonth, money, SALES_FIRST_MONTH, type SalesBranch, vndExact } from '../sales';
import { dm, monthView } from '../view';
import { CopyMessage } from './CopyMessage';
import type { ShownMonth } from './types';

const MOST_DAYS_NAMED = 10;

export function MonthTop({ branch, data }: { branch: SalesBranch; data: ShownMonth }) {
  const me = useMe();
  const { to, month, days } = data;
  const newest = month === data.lastDate.slice(0, 7);
  const withKpi = month >= SALES_FIRST_MONTH;
  const target = targetFor(useKpiStore(), branch.code, month);
  const b = branchMonth([branch], days, to, { [branch.code]: target })[0];
  const v = monthView([b], days, to);
  const visits = visitsOf(days);
  const pace = withKpi ? againstPace(v, to) : null;
  const need = withKpi && newest && v.lack > 0 ? v.need : null;
  return (
    <section className="hg-panel sl-month">
      <div className="sl-top">
        <div>
          <p className="hg-lb">
            Doanh thu tháng {monthName(month)}
            {newest && `, đến hết ${dm(to)}`}
          </p>
          <div className="hg-n hg-big" title={vndExact(b.revenueMonth)}>
            <Money v={b.revenueMonth} />
          </div>
          <PaceLine pace={pace} />
        </div>
        <div className="sl-facts">
          <div>
            <p className="hg-lb">{newest ? 'Mỗi ngày đang thu' : 'Trung bình mỗi ngày'}</p>
            <span className="hg-n">
              <Money v={v.average} />
            </span>
          </div>
          {need !== null && (
            <div>
              <p className="hg-lb">Từ {dm(dayjs(to).add(1, 'day').format('YYYY-MM-DD'))} mỗi ngày cần</p>
              <span className="hg-n">
                <Money v={need} />
              </span>
            </div>
          )}
        </div>
      </div>
      {withKpi ? (
        <PaceBar
          view={v}
          pace={pace}
          date={to}
          more={
            <>
              {b.remaining > 0 && `, còn thiếu ${money(b.remaining)}`}{' '}
              {mayOpen(me.role, 'kpi-targets') && (
                <button type="button" className="hg-b hg-lk sl-edit" onClick={() => go('kpi-targets', branchQuery(branch.code))}>
                  Sửa KPI
                </button>
              )}
            </>
          }
        >
          <Visits n={visits} newest={newest} />
        </PaceBar>
      ) : (
        <div className="ov-under">
          <Visits n={visits} newest={newest} />
        </div>
      )}
      {b.missing.length > 0 && (
        <p className="hg-lb sl-missing">
          Chưa có sổ thu <b>{b.missing.length} ngày</b>
          {b.missing.length <= MOST_DAYS_NAMED && `: ${b.missing.map(dm).join(', ')}`}. Các ngày này đang tính là 0.
        </p>
      )}
      {newest && (
        <div className="sl-act">
          <CopyMessage branch={b} date={to} />
        </div>
      )}
    </section>
  );
}

const Visits = ({ n, newest }: { n: number | null; newest: boolean }) =>
  n === null ? null : (
    <p className="hg-lb">
      <b>{n.toLocaleString('vi-VN')}</b> lượt khách {newest ? 'từ đầu tháng' : 'cả tháng'}
    </p>
  );
