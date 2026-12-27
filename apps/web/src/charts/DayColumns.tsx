// The days of a month as columns from zero (Tổng quan, Kinh doanh, a branch). Every column carries its amount and every missing day says so:
// nobody has to point at it (user, 27/12). Where a row is too narrow for the amounts, the month goes over two or three rows.
import type { CSSProperties, ReactNode } from 'react';
import { useWidth } from '../look/motion';
import { gapRuns, inMillions, rowsFor } from './day-rows';
import { RailBox, usePick } from './pick';

const FOOT = 35; // the day, and T7 or CN under it
const TOP = 22; // room for the amount over the tallest column
const RAIL = 32; // the box of a day stands above its row
const HEIGHT = [196, 130, 124]; // of a row, by the number of rows

type Props = {
  /** One per day from the 1st to the newest day; null = nothing known for that day. */
  values: (number | null)[];
  /** Days in the month, and its number for the dates of missing days. */
  days: number;
  month: number;
  /** Days after the newest one that are over but not in yet. */
  waiting: number;
  /** What each day after the newest one has to bring; null = no day left, or KPI reached. */
  need: number | null;
  /** Why a day has no amount, in two or three words. */
  why: (i: number) => string;
  /** The amount is there, but not of every branch: a star at the day. */
  partly: (i: number) => boolean;
  /** "T7", "CN" or null: the best days are weekends, so they are marked. */
  weekend: (i: number) => string | null;
  tip: (i: number) => ReactNode;
  label: string;
  /** Pressing a day that is over (or Enter on it). `chosen`: the day that stands out, else the newest one. */
  onPick?: (i: number) => void;
  chosen?: number;
};

export function DayColumns({ values, days, month, waiting, need, why, partly, weekend, tip, label, onPick, chosen }: Props) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const last = values.length - 1;
  const hot = chosen ?? last;
  const from = Math.min(days, values.length + waiting); // the first day still to come
  const level = from < days ? need : null;
  const most = Math.max(...values.map((v) => v ?? 0), level ?? 0, 1);
  const { rows, per } = rowsFor(W, days, most >= 999.5e6);
  const h = HEIGHT[Math.min(rows, HEIGHT.length) - 1];
  const s = W / per;
  const B = h - FOOT;
  const y = (v: number) => B - ((B - TOP) * v) / most;
  const line = level === null ? null : y(level);
  const box = Math.min(line === null ? y(most * 0.7) : line + 6, B - 40); // of missing days, just under the dashed line
  const gone = (i: number) => i < from && (values[i] ?? null) === null;
  // A row without any amount (the end of the month on a phone) leaves out the empty part on top.
  const cut = Array.from({ length: rows }, (_, r) => (r > 0 && !values.slice(r * per, (r + 1) * per).some((v) => v !== null) ? Math.max(0, Math.min(line ?? B, box) - 10) : 0));
  const tops = cut.map((_, r) => r * h - cut.slice(0, r).reduce((a, c) => a + c, 0));
  const all = rows * h - cut.reduce((a, c) => a + c, 0);
  const rowAt = (py: number) => Math.max(0, tops.findLastIndex((t) => py >= t));
  const pick = usePick({ count: days, home: Math.max(0, hot), onPick: onPick && ((i) => i <= last && onPick(i)), at: (px, py) => rowAt(py) * per + Math.min(per - 1, Math.max(0, Math.floor(px / s))) });

  const draw = () => {
    const w = Math.min(28, s * 0.68);
    const mid = (i: number) => s * ((i % per) + 0.5);
    const column = (v: number, i: number) => {
      const [x, top] = [mid(i) - w / 2, Math.min(y(v), B - 1)];
      const r = Math.min(3, w / 2, B - top);
      return (
        <g key={i}>
          <path className="gw" style={{ '--i': i } as CSSProperties} fill="var(--col)" opacity={i === hot || i === pick.hover ? 1 : 0.5} d={`M${x} ${B}V${top + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${B}z`} />
          <text x={mid(i)} y={top - 6} textAnchor="middle" className={i === hot ? 'amt hot' : 'amt'}>
            {inMillions(v, most)}
          </text>
        </g>
      );
    };
    const row = (r: number) => {
      const [a, z] = [r * per, Math.min(days, (r + 1) * per)];
      const left = Math.max(a, values.length); // the first day of this row that is not in
      return (
        <g key={r} transform={`translate(0 ${tops[r] - cut[r]})`}>
          {line !== null && left < z && <path className="late" d={`M${s * (left - a)} ${line}H${s * (z - a)}`} stroke="var(--ink2)" strokeWidth="1.5" strokeDasharray="6 4" />}
          {values.slice(a, z).map((v, k) => v !== null && column(v, a + k))}
          {gapRuns(a, z, gone, why).map(({ start, end, word }) => {
            const [n, x] = [end - start, s * (start - a)];
            const [wide, cx, top] = [n * s, x + (n * s) / 2, n * s > 44 ? box : cut[r] || TOP];
            const lines = wide > 96 ? [word, n > 1 ? `${start + 1}–${end}/${month}` : `${end}/${month}`] : word.split(/ (?=có|duyệt)/);
            return (
              <g key={start} className="late">
                <rect x={x + 2} y={top} width={wide - 4} height={B - top} rx="6" fill="var(--up2)" stroke="var(--ink3)" strokeDasharray="4 4" />
                {wide > 44 ? (
                  <text className="gap" textAnchor="middle" y={(top + B) / 2 - 3}>
                    {lines.map((l, k) => (
                      <tspan key={l} x={cx} dy={k * 16}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                ) : (
                  <text className="gap thin" textAnchor="middle" transform={`translate(${cx + 4} ${(top + B) / 2}) rotate(-90)`}>
                    {word}
                  </text>
                )}
              </g>
            );
          })}
          <path d={`M0 ${B + 0.5}H${s * (z - a)}`} stroke="var(--line2)" />
          {Array.from({ length: z - a }, (_, k) => a + k).map((i) => (
            <g key={i}>
              <text x={mid(i)} y={B + 16} textAnchor="middle" className={i === hot ? 'hot' : gone(i) ? 'no' : undefined}>
                {i + 1}
                {i <= last && !gone(i) && partly(i) && <tspan className="star">*</tspan>}
              </text>
              {weekend(i) && (
                <text x={mid(i)} y={B + 29} textAnchor="middle" className="wk">
                  {weekend(i)}
                </text>
              )}
            </g>
          ))}
        </g>
      );
    };
    const top = pick.shown <= last && !gone(pick.shown) ? y(values[pick.shown] ?? 0) - 16 : pick.shown < from ? box : (line ?? B);
    const r = Math.floor(pick.shown / per);
    return (
      <>
        <svg height={all} role="img" aria-label={label} style={onPick && { cursor: 'pointer' }} {...pick.bind}>
          <rect width={W} height={all} fill="transparent" />
          {Array.from({ length: rows }, (_, r) => row(r))}
        </svg>
        <div className="ov-rail" style={{ top: tops[r] - RAIL }}>
          <RailBox x={mid(pick.shown)} y={top - cut[r] + RAIL} width={W} line>
            {tip(pick.shown)}
          </RailBox>
        </div>
      </>
    );
  };
  return (
    <div ref={ref} className={`hg-plot hg-quiet ov-days${pick.hover !== null ? ' hg-hov' : ''}`} style={{ minHeight: all }}>
      {W > 0 && draw()}
    </div>
  );
}
