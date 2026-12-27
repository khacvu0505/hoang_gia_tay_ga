// Trễ and vắng of every day as two rows of columns on one scale. Each column carries its number, so nobody has to point at it (user, 27/12).
// Where a row is too narrow for the numbers, the days go over two rows of both.
import type { CSSProperties, ReactNode } from 'react';
import dayjs from 'dayjs';
import type { DayCounts } from '../dashboard/dailyCounts';
import { useWidth } from '../look/motion';
import { STATUS_COLOR } from './palette';
import { gapRuns } from './day-rows';
import { RailBox, usePick } from './pick';

const DAY = 20; // px a day needs for two digits
const NAME = 20; // the word over a row
const TOP = 17; // room for the number over the tallest column
const TALL = 72; // the most people of all days
const LEAST = { late: 30, absent: 14 }; // the upper row has room for "chưa có" also when nobody was late
const FOOT = 37; // the day, and T7 or CN under it
const RAIL = 32; // the box of a day stands above its row
const ROWS = ['late', 'absent'] as const;
const WORD = { late: 'Trễ', absent: 'Vắng' };
const WEEKEND: Record<number, string> = { 0: 'CN', 6: 'T7' };

type Props = { days: DayCounts[]; /** The day of the page; -1 = not among these. */ chosen: number; tip: (i: number) => ReactNode; onPick: (i: number) => void };

export function TwoCounts({ days, chosen, tip, onPick }: Props) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const per = W >= days.length * DAY ? days.length : Math.ceil(days.length / 2);
  const parts = Math.ceil(days.length / per);
  const s = W / Math.max(per, 7); // three days do not become three walls
  const most = Math.max(1, ...days.flatMap((d) => [d.late, d.absent]));
  const tall = (k: (typeof ROWS)[number]) => Math.max(LEAST[k], (TALL * Math.max(...days.map((d) => d[k]))) / most);
  const base = { late: NAME + TOP + tall('late'), absent: 0 };
  base.absent = base.late + 14 + NAME + TOP + tall('absent');
  const h = base.absent + FOOT;
  const gone = (i: number) => days[i].why !== null;
  const at = (x: number, y: number) => Math.min(parts - 1, Math.max(0, Math.floor(y / h))) * per + Math.min(per - 1, Math.max(0, Math.floor(x / s)));
  const pick = usePick({ count: days.length, home: chosen >= 0 ? chosen : days.length - 1, at, onPick: (i) => !gone(i) && onPick(i) });
  const label = `Trễ và vắng mỗi ngày: ${days.map((d) => `${dayjs(d.date).format('DD/MM')} ${d.why ?? `trễ ${d.late}, vắng ${d.absent}`}`).join('; ')}`;

  const draw = () => {
    const w = Math.min(38, s * 0.7);
    const mid = (i: number) => s * ((i % per) + 0.5);
    const column = (k: (typeof ROWS)[number], i: number) => {
      const [v, B] = [days[i][k], base[k]];
      const top = B - (TALL * v) / most;
      const r = Math.min(3, w / 2, B - top);
      const hot = i === chosen;
      return (
        <g key={i}>
          {v > 0 && <path className="gw" style={{ '--i': i } as CSSProperties} fill={STATUS_COLOR[k]} opacity={hot || i === pick.hover ? 1 : 0.5} d={`M${mid(i) - w / 2} ${B}V${top + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${B}z`} />}
          <text x={mid(i)} y={top - 5} textAnchor="middle" className={hot ? 'n hot' : 'n'}>
            {v}
          </text>
        </g>
      );
    };
    const part = (p: number) => {
      const [a, z] = [p * per, Math.min(days.length, (p + 1) * per)];
      const own = Array.from({ length: z - a }, (_, k) => a + k);
      return (
        <g key={p} transform={`translate(0 ${p * h})`}>
          {ROWS.map((k) => (
            <g key={k}>
              <text x={0} y={base[k] - tall(k) - TOP - 7} className="hot name">{WORD[k]}</text>
              {own.filter((i) => !gone(i)).map((i) => column(k, i))}
              <path d={`M0 ${base[k] + 0.5}H${s * (z - a)}`} stroke="var(--line2)" />
            </g>
          ))}
          {gapRuns(a, z, gone, (i) => days[i].why!).map(({ start, end, word }) => {
            const [x, wide] = [s * (start - a), s * (end - start)];
            const [cx, cy] = [x + wide / 2, (NAME + base.late) / 2 + 2];
            return (
              <g key={start} className="late">
                {ROWS.map((k) => (
                  <rect key={k} x={x + 2} y={base[k] - tall(k) - TOP + 2} width={wide - 4} height={tall(k) + TOP - 2} rx="6" fill="var(--up2)" stroke="var(--ink3)" strokeDasharray="4 4" />
                ))}
                <text className="gap" textAnchor="middle" {...(wide > 60 ? { x: cx, y: cy } : { transform: `translate(${cx + 4} ${cy}) rotate(-90)` })}>
                  {word}
                </text>
              </g>
            );
          })}
          {own.map((i) => {
            const d = dayjs(days[i].date);
            return (
              <g key={i}>
                <text x={mid(i)} y={base.absent + 16} textAnchor="middle" className={i === chosen ? 'hot' : undefined}>
                  {d.date()}
                  {days[i].partly && <tspan className="star">*</tspan>}
                </text>
                {WEEKEND[d.day()] && <text x={mid(i)} y={base.absent + 30} textAnchor="middle" className="wk">{WEEKEND[d.day()]}</text>}
              </g>
            );
          })}
        </g>
      );
    };
    const now = days[pick.shown];
    return (
      <>
        <svg height={parts * h} role="img" aria-label={label} style={{ cursor: 'pointer' }} {...pick.bind}>
          <rect width={W} height={parts * h} fill="transparent" />
          {Array.from({ length: parts }, (_, p) => part(p))}
        </svg>
        <div className="cc-rail" style={{ top: Math.floor(pick.shown / per) * h - RAIL + 14 }}>
          <RailBox x={mid(pick.shown)} y={(now.why ? NAME : base.late - (TALL * now.late) / most - 18) + RAIL - 14} width={W} line>
            {tip(pick.shown)}
          </RailBox>
        </div>
      </>
    );
  };
  return (
    <div ref={ref} className={`hg-plot hg-quiet cc-days${pick.hover !== null ? ' hg-hov' : ''}`} style={{ minHeight: parts * h }}>
      {W > 0 && draw()}
    </div>
  );
}
