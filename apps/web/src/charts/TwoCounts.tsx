// Trễ and vắng of every day: two columns side by side, so one look at a day gives both (user, 27/12). Each column carries its number.
// Where a row is too narrow for the numbers, the days go over two rows or more.
import type { CSSProperties, ReactNode } from 'react';
import dayjs from 'dayjs';
import type { DayCounts } from '../dashboard/dailyCounts';
import { useWidth } from '../look/motion';
import { STATUS_COLOR } from './palette';
import { gapRuns } from './day-rows';
import { RailBox, usePick } from './pick';

const DAY = 38; // px a day needs for two numbers of two digits
const TOP = 22; // room for the number over the tallest column, with some air above
const TALL = 110; // the most people of all days
const FOOT = 42; // the day, and T7 or CN under it
const ROW = TOP + TALL + FOOT;
const BASE = TOP + TALL;
const RAIL = 32; // the box of a day stands above its row
const PAIR = ['late', 'absent'] as const;
const WEEKEND: Record<number, string> = { 0: 'CN', 6: 'T7' };

type Props = { days: DayCounts[]; /** The day of the page; -1 = not among these. */ chosen: number; tip: (i: number) => ReactNode; onPick: (i: number) => void };

export function TwoCounts({ days, chosen, tip, onPick }: Props) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const parts = W > 0 ? Math.max(1, Math.ceil((days.length * DAY) / W)) : 1;
  const per = Math.ceil(days.length / parts);
  const s = W / Math.max(per, 7); // three days do not become three walls
  const most = Math.max(1, ...days.flatMap((d) => [d.late, d.absent]));
  const gone = (i: number) => days[i].why !== null;
  const at = (x: number, y: number) => Math.min(parts - 1, Math.max(0, Math.floor(y / ROW))) * per + Math.min(per - 1, Math.max(0, Math.floor(x / s)));
  const pick = usePick({ count: days.length, home: chosen >= 0 ? chosen : days.length - 1, at, onPick: (i) => !gone(i) && onPick(i) });
  const label = `Trễ và vắng mỗi ngày: ${days.map((d) => `${dayjs(d.date).format('DD/MM')} ${d.why ?? `trễ ${d.late}, vắng ${d.absent}`}`).join('; ')}`;

  const draw = () => {
    const w = Math.min(20, s * 0.38);
    const tag = Math.min(40, s - 4);
    const mid = (i: number) => s * ((i % per) + 0.5);
    const high = (v: number) => (TALL * v) / most;
    const column = (k: (typeof PAIR)[number], i: number) => {
      const v = days[i][k];
      const x = k === 'late' ? mid(i) - w - 1 : mid(i) + 1;
      const top = BASE - high(v);
      const r = Math.min(3, w / 2, BASE - top);
      const hot = i === chosen;
      return (
        <g key={k}>
          {v > 0 && <path className="gw" style={{ '--i': i } as CSSProperties} fill={STATUS_COLOR[k]} opacity={hot ? 1 : i === pick.hover ? 0.75 : 0.5} d={`M${x} ${BASE}V${top + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${BASE}z`} />}
          <text x={x + w / 2} y={top - 5} textAnchor="middle" className={hot ? 'n hot' : 'n'}>
            {v}
          </text>
        </g>
      );
    };
    const part = (p: number) => {
      const [a, z] = [p * per, Math.min(days.length, (p + 1) * per)];
      const own = Array.from({ length: z - a }, (_, k) => a + k);
      return (
        <g key={p} transform={`translate(0 ${p * ROW})`}>
          {own.filter((i) => !gone(i)).map((i) => <g key={i}>{PAIR.map((k) => column(k, i))}</g>)}
          <path d={`M0 ${BASE + 0.5}H${s * (z - a)}`} stroke="var(--line2)" />
          {gapRuns(a, z, gone, (i) => days[i].why!).map(({ start, end, word }) => {
            const [x, wide] = [s * (start - a), s * (end - start)];
            const [cx, cy] = [x + wide / 2, TOP + TALL / 2 + 4];
            return (
              <g key={start} className="late">
                <rect x={x + 3} y={TOP} width={wide - 6} height={TALL} rx="6" fill="var(--up2)" stroke="var(--ink3)" strokeDasharray="4 4" />
                <text className="gap" textAnchor="middle" {...(wide > 60 ? { x: cx, y: cy } : { transform: `translate(${cx + 4} ${cy}) rotate(-90)` })}>
                  {word}
                </text>
              </g>
            );
          })}
          {own.map((i) => {
            const d = dayjs(days[i].date);
            return (
              <g key={i} className={i === chosen ? 'now' : undefined}>
                {/* The day of the page wears a tag, as in a calendar. */}
                {i === chosen && <rect x={mid(i) - tag / 2} y={BASE + 5} width={tag} height={WEEKEND[d.day()] ? 32 : 19} rx="7" />}
                <text x={mid(i)} y={BASE + 19} textAnchor="middle">
                  {d.date()}
                  {days[i].partly && <tspan className="star">*</tspan>}
                </text>
                {WEEKEND[d.day()] && <text x={mid(i)} y={BASE + 32} textAnchor="middle" className="wk">{WEEKEND[d.day()]}</text>}
              </g>
            );
          })}
        </g>
      );
    };
    const now = days[pick.shown];
    return (
      <>
        <svg height={parts * ROW} role="img" aria-label={label} style={{ cursor: 'pointer' }} {...pick.bind}>
          <rect width={W} height={parts * ROW} fill="transparent" />
          {Array.from({ length: parts }, (_, p) => part(p))}
        </svg>
        <div className="cc-rail" style={{ top: Math.floor(pick.shown / per) * ROW - RAIL }}>
          <RailBox x={mid(pick.shown)} y={(now.why ? TOP : BASE - high(Math.max(now.late, now.absent)) - 18) + RAIL} width={W} line>
            {tip(pick.shown)}
          </RailBox>
        </div>
      </>
    );
  };
  return (
    <>
      <p className="cc-key">
        <span><i style={{ background: STATUS_COLOR.late }} />Người trễ</span>
        <span><i style={{ background: STATUS_COLOR.absent }} />Người vắng</span>
      </p>
      <div ref={ref} className={`hg-plot hg-quiet cc-days${pick.hover !== null ? ' hg-hov' : ''}`} style={{ minHeight: parts * ROW }}>
        {W > 0 && draw()}
      </div>
    </>
  );
}
