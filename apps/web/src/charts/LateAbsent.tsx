// Late and absent people over time, from zero. Days: two smooth lines; a click on a day chooses it. Weeks, or very few people: columns,
// because a curve between 0, 2 and 1 would only jump.
import { useId, type CSSProperties, type ReactNode } from 'react';
import type { TrendPoint } from '../dashboard/trend';
import { useTween, useWidth } from '../look/motion';
import { curve } from './curve';
import { RailBox, usePick } from './pick';

const LEFT = 34;
const RIGHT = 70; // room for "10 trễ" at the end of a line
const FOOT = 26;
/** At most this many people late or absent in a day → columns. */
export const FEW = 4;
const vn = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

export function LateAbsent({ points, grain, selected, onPick, tip }: { points: TrendPoint[]; grain: 'day' | 'week'; selected: number; onPick?: (i: number) => void; tip: (i: number) => ReactNode }) {
  const id = useId();
  const [ref, W] = useWidth<HTMLDivElement>();
  const n = points.length;
  const most = Math.max(...points.flatMap((p) => [p.late, p.absent]), 1);
  const columns = grain === 'week' || most <= FEW || n < 3;
  const t = useTween({ late: points.map((p) => p.late), absent: points.map((p) => p.absent), top: [most] });
  const phone = W < 600;
  const h = phone ? 230 : 250;
  const top = phone ? 66 : 44;
  const right = phone || columns ? 12 : RIGHT;
  const slot = columns ? Math.min((W - LEFT - right) / n, 200) : (W - LEFT - right) / Math.max(1, n - 1);
  const x = (i: number) => LEFT + slot * (columns ? i + 0.5 : i);
  const home = selected >= 0 ? selected : n - 1;
  const pick = usePick({ count: n, home, at: (px) => (columns ? Math.floor((px - LEFT) / slot) : Math.round((px - LEFT) / slot)), onPick });

  const draw = () => {
    const B = h - FOOT;
    const y = (v: number) => B - ((B - top) * v) / t.top[0]!;
    const step = most > 200 ? 100 : most > 100 ? 50 : most > 40 ? 20 : most > 20 ? 10 : most > 12 ? 5 : most > 5 ? 2 : 1;
    const late = t.late.map((v, i) => [x(i), y(v!)] as [number, number]);
    const absent = t.absent.map((v, i) => [x(i), y(v!)] as [number, number]);
    const every = Math.ceil((grain === 'week' ? 96 : phone ? 22 : 46) / slot);
    const name = (p: TrendPoint) => (grain === 'day' && phone && n <= 31 ? String(Number(p.label.slice(0, 2))) : p.label);
    const bw = Math.min(grain === 'week' ? 44 : 14, slot * 0.26);
    const s = pick.shown;
    const numbers = grain === 'week' && slot > 90; // on the columns; the box would only say them again, and lie over them
    const end = n - 1;
    const near = Math.abs(late[end][1] - absent[end][1]) < 16;
    const lateUp = late[end][1] <= absent[end][1] ? -1 : 1;
    return (
      <>
        <svg height={h} role="img" aria-label="Số người trễ và vắng. Phím mũi tên để xem, Enter để chọn." style={onPick ? { cursor: 'pointer' } : undefined} {...pick.bind}>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--col)" stopOpacity=".4" />
              <stop offset="1" stopColor="var(--col)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width={W} height={h} fill="transparent" />
          {Array.from({ length: Math.floor(most / step) + 1 }, (_, i) => i * step).map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={W} y1={y(v)} y2={y(v)} stroke="var(--line)" />
              <text x={LEFT - 12} y={y(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            i === selected || ((end - i) % every === 0 && (selected < 0 || Math.abs(i - selected) >= every)) ? (
              <text key={p.label} x={x(i)} y={h - 5} textAnchor="middle" className={i === selected ? 'hot' : undefined}>
                {name(p)}
              </text>
            ) : null,
          )}
          {columns ? (
            points.map((p, i) => (
              <g key={i} className={`hg-col${i === s ? ' sel' : ''}`}>
                {(['late', 'absent'] as const).map((k, side) => {
                  const v = t[k][i] ?? 0;
                  const left = side === 0 ? x(i) - bw - 1 : x(i) + 1;
                  return (
                    <g key={k}>
                      <rect className="gw" style={{ '--i': i } as CSSProperties} x={left} y={y(v)} width={bw} height={Math.max(0, B - y(v))} rx="2" fill={k === 'late' ? 'var(--col)' : 'var(--ink)'} />
                      {numbers && (
                        <text className="hot late" x={left + bw / 2} y={y(v) - 8} textAnchor="middle">
                          {vn(p[k])}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            ))
          ) : (
            <>
              <path className="fd" fill={`url(#${id})`} d={`${curve(late)}V${B}H${LEFT}z`} />
              <path className="dw" pathLength="1" fill="none" stroke="var(--col2)" strokeWidth="3" strokeLinecap="round" d={curve(late)} />
              <path className="dw" pathLength="1" fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" d={curve(absent)} />
              {selected >= 0 && (
                <g className="late">
                  <line x1={x(selected)} x2={x(selected)} y1={top - 8} y2={B} stroke="var(--line2)" />
                  <circle cx={x(selected)} cy={late[selected][1]} r="5" fill="var(--acc)" style={{ filter: 'drop-shadow(0 0 6px var(--glow))' }} />
                  <circle cx={x(selected)} cy={absent[selected][1]} r="4.5" fill="var(--ink)" />
                </g>
              )}
              {!phone && (
                <g className="hg-rest late">
                  <text className="hot" x={x(end) + 13} y={late[end][1] + 4 + (near ? lateUp * 8 : 0)}>
                    {vn(points[end].late)} trễ
                  </text>
                  <text className="hot" x={x(end) + 13} y={absent[end][1] + 4 - (near ? lateUp * 8 : 0)}>
                    {vn(points[end].absent)} vắng
                  </text>
                </g>
              )}
            </>
          )}
        </svg>
        {!numbers && (
          <RailBox x={x(s)} y={B} width={W} line={!phone}>
            {tip(s)}
          </RailBox>
        )}
      </>
    );
  };
  return (
    <div ref={ref} className={`hg-plot hg-quiet${pick.hover !== null ? ' hg-hov' : ''}`} style={{ minHeight: h }}>
      {W > 0 && n > 0 && draw()}
    </div>
  );
}
