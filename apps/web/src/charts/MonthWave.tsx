// "Thước tháng": the days of a month as one smooth line, then a dotted line at the level needed until the last day.
import { useId, type ReactNode } from 'react';
import { useTween, useWidth } from '../look/motion';
import { money } from '../sales/sales';
import { curve, dayMarks, floorOf, parts } from './curve';
import { RailBox, usePick } from './pick';

const FOOT = 24;

export function MonthWave({
  values,
  days,
  month,
  need,
  size,
  note,
  tip,
  label,
}: {
  /** One per day from the 1st to the day shown; null = nothing known for that day. */
  values: (number | null)[];
  /** Days in the month, and its number for the label under the newest day. */
  days: number;
  month: number;
  /** Per day until the end of the month; null = no day left. */
  need: number | null;
  size: { height: number; top: number };
  /** Beside the newest amount on wide screens: "thiếu 2 sổ thu". */
  note?: string;
  /** With it, pointing at a day shows this. Also asked for days still to come. */
  tip?: (i: number) => ReactNode;
  label: string;
}) {
  const id = useId();
  const [ref, W] = useWidth<HTMLDivElement>();
  const known = values.filter((v): v is number => v !== null);
  const all = need === null ? known : [...known, need];
  const t = useTween({ v: values, need: [need], lo: [floorOf(all)], top: [Math.max(...all, 1)] });
  const last = values.findLastIndex((v) => v !== null);
  const pick = usePick({ count: days, home: Math.max(0, last), at: (x) => Math.floor((x / W) * days) });
  const wide = W > 600;
  const { height: h, top } = size;

  const draw = () => {
    const lo = t.lo[0]!;
    const s = W / days;
    const B = h - FOOT;
    const x = (i: number) => s * (i + 0.5);
    const y = (v: number) => B - ((B - top) * (v - lo)) / (t.top[0]! - lo || 1);
    const lines = parts(t.v, x, y);
    const marks = dayMarks(days, values.length - 1);
    const axis = `M0 ${B + 0.5}H${W}${Array.from({ length: days }, (_, i) => `M${x(i).toFixed(1)} ${B}v${marks.includes(i) ? 8 : 4}`).join('')}`;
    const v = last >= 0 ? (t.v[last] ?? 0) : 0;
    const [lx, ly] = [x(Math.max(0, last)), y(v)];
    const level = t.need[0];
    const yn = level === null ? 0 : y(level);
    const under = level !== null && v < level; // the newest day is under the level: its words go below it
    const best = tip ? values.indexOf(Math.max(...known)) : -1;
    const [bx, by] = [Math.max(74, Math.min(W - 74, x(best))), y(t.v[best] ?? 0)];
    const bestFits = best >= 0 && best !== last && known.length > 2 && !(Math.abs(bx - lx) < 125 && Math.abs(by - ly) < 34);
    const i = pick.shown;
    const hv = i < values.length ? (t.v[i] ?? lo) : (level ?? lo);
    return (
      <>
        <svg height={h} role="img" aria-label={label} {...(tip ? pick.bind : {})}>
          <defs>
            <linearGradient id={`${id}a`} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--col)" stopOpacity=".42" />
              <stop offset="1" stopColor="var(--col)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1="0" x2={lx + 1} y1="0" y2="0">
              <stop stopColor="var(--col)" stopOpacity=".6" />
              <stop offset="1" stopColor="var(--col2)" />
            </linearGradient>
          </defs>
          <rect width={W} height={h} fill="transparent" />
          <path className="fd" fill={`url(#${id}a)`} d={lines.map((p) => `${curve(p)}V${B}H${p[0][0].toFixed(1)}z`).join('')} />
          <path d={axis} stroke="var(--line2)" fill="none" />
          <path className="dw" pathLength="1" fill="none" stroke={`url(#${id}l)`} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d={lines.map(curve).join('')} />
          {level !== null && last >= 0 && last < days - 1 && (
            <path className="late" fill="none" stroke="var(--ink3)" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" d={`M${lx} ${ly}C${lx + s / 2} ${ly} ${lx + s / 2} ${yn} ${lx + s} ${yn}H${x(days - 1)}`} />
          )}
          {last >= 0 && (
            <g className="late">
              <circle cx={lx} cy={ly} r="11" fill="var(--acc)" opacity=".2" />
              <circle cx={lx} cy={ly} r="5" fill="var(--acc)" style={{ filter: 'drop-shadow(0 0 6px var(--glow))' }} />
            </g>
          )}
          <g className="late">
            {marks.map((m) => (
              <text key={m} x={x(m)} y={h - 3} textAnchor="middle" className={m === values.length - 1 ? 'hot' : undefined}>
                {m === values.length - 1 ? `${m + 1}/${month}` : m + 1}
              </text>
            ))}
            {lo > 0 && (
              <text x="0" y={B - 6}>
                đáy hình: {money(Math.round(lo))}
              </text>
            )}
            {level !== null && (
              <text x={W} y={under ? yn - 10 : yn + 19} textAnchor="end">
                cần {money(level)}
                {wide && ' mỗi ngày'}
              </text>
            )}
            {last >= 0 && (
              <g className="hg-rest">
                <text className="hot" x={lx + (wide ? 13 : 0)} y={under ? ly + (wide ? 19 : 24) : ly - 14} textAnchor={wide ? 'start' : 'middle'}>
                  {money(v)}
                  {note && wide && (
                    <tspan className="so" dx="7">
                      {note}
                    </tspan>
                  )}
                </text>
                {bestFits && (
                  <text x={bx} y={by - 11} textAnchor="middle">
                    cao nhất {best + 1}/{month}: {money(t.v[best] ?? 0)}
                  </text>
                )}
              </g>
            )}
          </g>
          <circle className="hg-hv" cx={x(i)} cy={y(hv)} r="5" fill="var(--ink)" stroke="var(--card)" strokeWidth="2" />
        </svg>
        {tip && (
          <RailBox x={x(i)} y={y(hv)} width={W} line={wide}>
            {tip(i)}
          </RailBox>
        )}
      </>
    );
  };
  return (
    <div ref={ref} className={`hg-plot hg-quiet${pick.hover !== null ? ' hg-hov' : ''}`} style={{ minHeight: h }}>
      {/* A tab that opens in the background has no width yet: nothing to draw until it has. */}
      {W > 0 && draw()}
    </div>
  );
}
