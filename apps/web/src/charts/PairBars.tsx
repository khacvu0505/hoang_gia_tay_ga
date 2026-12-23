// This period next to the one before, column by column.
import type { ReactNode } from 'react';
import { useTween, useWidth } from '../look/motion';
import { pct1 } from '../sales/sales';
import { niceStep } from './curve';
import { RailBox, usePick } from './pick';

export type Pair = { now: number; before: number };
const MOST = 12; // a year
const LEFT = 50;
const FOOT = 24;
const vn = (n: number, d: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });

const column = (x: number, y: number, w: number, y0: number) => {
  const r = Math.min(3, w / 2, Math.max(0, y0 - y));
  return w < 1 ? '' : `M${x} ${y0}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y0}z`;
};

/** `name`: the words under a column, given how wide it is. `tip`: what the box says about it. */
export function PairBars({ pairs, name, tip, label }: { pairs: Pair[]; name: (i: number, width: number) => string; tip: (i: number) => ReactNode; label: string }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const n = pairs.length;
  const pad = (f: (p: Pair, i: number) => number, rest: number) => Array.from({ length: MOST }, (_, i) => (i < n ? f(pairs[i], i) : rest));
  // 7 columns become 12: each column moves to its new place and height instead of a jump.
  const t = useTween({ now: pad((p) => p.now, 0), before: pad((p) => p.before, 0), x: pad((_, i) => (i + 0.5) / n, 1), w: pad(() => 1 / n, 0), top: [Math.max(...pairs.flatMap((p) => [p.now, p.before]), 1) * 1.02] });
  const phone = W < 560;
  const h = phone ? 258 : 312;
  const top = 80;
  const room = W - LEFT;
  const pick = usePick({ count: n, home: n - 1, at: (x) => Math.floor(((x - LEFT) / room) * n) });

  const draw = () => {
    const y0 = h - FOOT;
    const max = t.top[0]!;
    const y = (v: number) => y0 - ((y0 - top) * v) / max;
    const goal = Math.max(...pairs.flatMap((p) => [p.now, p.before]), 1) * 1.02;
    const step = niceStep(goal);
    const lines = Array.from({ length: Math.floor(goal / step) + 1 }, (_, i) => i * step);
    const slot = room / n;
    const s = pick.shown;
    return (
      <>
        <svg height={h} role="img" aria-label={label} {...pick.bind}>
          <rect width={W} height={h} fill="transparent" />
          {lines.map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={W} y1={y(v)} y2={y(v)} stroke="var(--line)" />
              <text x={LEFT - 9} y={y(v) + 4} textAnchor="end">
                {v === 0 ? '0' : goal >= 1e9 ? `${vn(v / 1e9, 1)} tỷ` : `${vn(v / 1e6, 1)} tr`}
              </text>
            </g>
          ))}
          {t.now.map((now, i) => {
            const w = room * t.w[i]!;
            const x = LEFT + room * t.x[i]!;
            const bw = Math.min(24, w * 0.32);
            const p = pairs[i];
            const change = p && p.before > 0 ? Math.round((p.now / p.before - 1) * 1000) : null;
            return (
              <g key={i} className={`hg-col${i === s ? ' sel' : ''}`}>
                <path className="gw" style={{ '--i': i } as React.CSSProperties} fill="var(--old)" d={column(x - bw - 1, y(t.before[i]!), bw, y0)} />
                <path className="gw" style={{ '--i': i + 1 } as React.CSSProperties} fill="var(--col)" d={column(x + 1, y(now!), bw, y0)} />
                {p && slot >= 54 && change !== null && (
                  <text className="late" x={x} y={y(Math.max(now!, t.before[i]!)) - 8} textAnchor="middle" style={change ? { fill: `var(--${change > 0 ? 'up' : 'down'})` } : undefined}>
                    {change ? `${change > 0 ? '▲' : '▼'} ${pct1(Math.abs(change) / 1000)}` : 'bằng'}
                  </text>
                )}
                {p && (
                  <text className="late" x={x} y={h - 6} textAnchor="middle">
                    {name(i, slot)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <RailBox x={LEFT + slot * (s + 0.5)} y={y(Math.max(pairs[s].now, pairs[s].before)) - (slot >= 54 ? 20 : 4)} width={W}>
          {tip(s)}
        </RailBox>
      </>
    );
  };
  return (
    <div ref={ref} className={`hg-plot${pick.hover !== null ? ' hg-hov' : ''}`} style={{ minHeight: h }}>
      {W > 0 && n > 0 && draw()}
    </div>
  );
}
