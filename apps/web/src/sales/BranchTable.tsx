// All branches in three groups, the slowest on top: who to call first. A row opens the branch.
import type { RefObject } from 'react';
import { BrandDot } from '../look/Look';
import { FAR_BEHIND, money, moneyColumn, paceOn, pct1, type BranchMonth, type PaceStatus } from './sales';
import { dm, type Known } from './view';

export const GROUPS: { status: PaceStatus; name: string }[] = [
  { status: 'behind', name: 'Chậm nhiều' },
  { status: 'near', name: 'Hơi chậm' },
  { status: 'ahead', name: 'Kịp' },
];
const tick = (x: number, h: number) => `M${x - 1.75} 17l${h * 0.16} ${-h}h3.5l${-h * 0.16} ${h}z`;
const LOOK = [[17, 'ink'], [12, 'ink2'], [7, 'old']] as const;

export function BranchTable({ shops, dates, known, date, brand, brands, lit, onOpen, head }: { shops: BranchMonth[]; dates: string[]; known: Known; date: string; brand: string | null; brands: string[]; lit: string | null; onOpen: (code: string) => void; head: RefObject<HTMLHeadingElement | null> }) {
  const slowFirst = [...shops].sort((a, b) => a.reached - b.reached);
  return (
    <section className="hg-tb">
      <h2 className="hg-h" ref={head} tabIndex={-1} style={{ scrollMarginTop: 16 }}>
        {brand && `${brand}, `}
        {shops.length} chi nhánh, nơi chậm nhất ở trên
      </h2>
      <p className="hg-lb" style={{ maxWidth: '88ch' }}>
        Hết ngày {dm(date)} phải đạt {pct1(paceOn(date))} KPI tháng mới kịp. Dưới {pct1(paceOn(date) * FAR_BEHIND)} là chậm nhiều (mức tạm đặt).
      </p>
      <table className="hg-t">
        <thead>
          <tr>
            <th>Chi nhánh</th>
            <th className="r">Doanh thu</th>
            <th className="r">Đạt KPI</th>
            <th className="sp">Từng ngày</th>
            <th className="r">Còn thiếu</th>
            <th className="r">Cần mỗi ngày</th>
            <th>
              <span className="hg-sr">Mở</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((g, i) => {
            const rows = slowFirst.filter((s) => s.status === g.status);
            if (rows.length === 0) return null;
            return [
              <tr key={g.status} className={`gr g${i}`}>
                <td colSpan={7}>
                  <svg className="hg-gt" aria-hidden>
                    {[0, 1, 2].map((n) => (
                      <path key={n} d={tick(3 + n * 7, LOOK[i][0])} fill={`var(--${LOOK[i][1]})`} />
                    ))}
                  </svg>
                  <b>{g.name}</b>
                  <span>
                    {rows.length} chi nhánh, còn thiếu {money(rows.reduce((a, s) => a + s.remaining, 0))}
                  </span>
                </td>
              </tr>,
              ...rows.map((s) => (
                <tr key={s.code} data-code={s.code} className={`rw g${i}${lit === s.code ? ' lit' : ''}`} onClick={() => onOpen(s.code)}>
                  <td>
                    {/* The row opens with a click; this button is for the keyboard and lets the click through to the row. */}
                    <button type="button" className="hg-b hg-nm">
                      <BrandDot brand={s.brand} brands={brands} />
                      <b>{s.name.split(' · ').at(-1)}</b>
                      <i>{s.code}</i>
                      <i className="br">{s.brand}</i>
                      {s.revenueDay === null ? <i>chưa có sổ {dm(date)}</i> : known(s.code, date) === null && <i>chờ duyệt {dm(date)}</i>}
                    </button>
                  </td>
                  <td className="hg-n r up">{moneyColumn(s.revenueMonth)}</td>
                  <td className="hg-n r">{pct1(s.reached)}</td>
                  <td className="sp">
                    <Spark values={dates.map((d) => known(s.code, d))} />
                  </td>
                  <td className="hg-n r dn">
                    {s.remaining > 0 ? (
                      <>
                        <span className="only-phone">thiếu </span>
                        {moneyColumn(s.remaining)}
                      </>
                    ) : (
                      'đã đạt'
                    )}
                  </td>
                  <td className="hg-n r need">{s.needPerDay === null || s.remaining === 0 ? '–' : moneyColumn(s.needPerDay)}</td>
                  <td className="go">
                    <svg className="hg-go" viewBox="0 0 24 24" aria-hidden>
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </td>
                </tr>
              )),
            ];
          })}
        </tbody>
      </table>
    </section>
  );
}

function Spark({ values }: { values: (number | null)[] }) {
  const have = values.filter((v): v is number => v !== null);
  if (have.length === 0) return null;
  const [lo, hi] = [Math.min(...have), Math.max(...have)];
  const x = (i: number) => 3 + (142 * i) / Math.max(1, values.length - 1);
  const y = (v: number) => 22 - (17 * (v - lo)) / (hi - lo || 1);
  const last = values.findLastIndex((v) => v !== null);
  const d = values.map((v, i) => (v === null ? '' : `${i === 0 || values[i - 1] === null ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join('');
  return (
    <svg className="spark" viewBox="0 0 150 26" preserveAspectRatio="none" aria-hidden>
      <path className="dw" pathLength="1" d={d} fill="none" stroke="var(--old)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path className="late" d={`M${x(last)} ${y(values[last]!)}h.01`} stroke="var(--col)" strokeWidth="5.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
