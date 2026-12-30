// Revenue against the KPI of the month: "Vượt 124 tr so với mức cần đến 22/12", and the bar with a mark where it should be by now.
import type { ReactNode } from 'react';
import { TickBar } from '../look/Look';
import type { Pace } from './pace';
import { vndExact, pct1 } from './sales';
import { dm, type MonthView } from './view';
import './month.css';

const TONE = { reached: 'hg-up', over: 'hg-up', even: '', under: 'hg-down' };

export const PaceLine = ({ pace }: { pace: Pace | null }) =>
  pace && (
    <p className="ov-pace">
      <b className={TONE[pace.kind]}>{pace.strong}</b>
      {pace.rest}
    </p>
  );

/** `more`: goes on after "Đạt 72,4% của KPI 8,57 tỷ". `children`: at the other end of that line. */
export function PaceBar({ view, pace, date, more, children }: { view: MonthView; pace: Pace | null; date: string; more?: ReactNode; children?: ReactNode }) {
  const share = view.target > 0 ? view.revenue / view.target : null;
  const need = pace && view.left > 0 && pace.kind !== 'reached' ? pace.need : undefined;
  return (
    <>
      {share !== null && pace && (
        <div className="ov-bar">
          {need !== undefined && (
            <span className="at" style={{ left: `${need * 100}%`, transform: `translateX(-${need * 100}%)` }}>
              đến {dm(date)} cần {pct1(need)}
            </span>
          )}
          <TickBar share={share} need={need} />
        </div>
      )}
      <div className="ov-under">
        <p className="hg-lb">
          {share !== null && (
            <>
              <b>Đạt {pct1(share)}</b> của KPI {vndExact(view.target)}
              {more}
            </>
          )}
        </p>
        {children}
      </div>
    </>
  );
}
