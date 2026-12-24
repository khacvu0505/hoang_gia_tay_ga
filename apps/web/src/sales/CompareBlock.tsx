// Doanh thu now against before: five periods to choose from with their change in sight, the columns of the chosen one, and the branches that moved most.
import { useState } from 'react';
import { Alert } from 'antd';
import { PairBars } from '../charts/PairBars';
import { Change, Loading } from '../look/Look';
import { useTween } from '../look/motion';
import { BarTip, barName } from './barText';
import { compareBars, compareLines, movers, PERIOD_NAME, type PeriodKey, type useCompare } from './compare';
import { moneyColumn, type BranchMonth } from './sales';

export function CompareBlock({ data, shops, onOpen, onPoint }: { data: ReturnType<typeof useCompare>; shops: BranchMonth[]; onOpen: (code: string) => void; onPoint: (code: string | null) => void }) {
  const [key, setKey] = useState<PeriodKey>('month');
  const { periods, err } = data;
  const keep = new Set(shops.map((s) => s.code));
  const lines = periods ? compareLines(periods, keep) : [];
  const line = lines.find((l) => l.key === key);
  const sum = useTween({ v: [line?.now ?? 0, line?.before ?? 0] });
  if (err) return <Alert type="error" showIcon title={`Không tải được phần so sánh: ${err}`} />;
  if (!periods || !line) return <Loading />;

  const period = periods.find((p) => p.key === key)!;
  const bars = compareBars(period, keep);
  const name = PERIOD_NAME[key];
  const [now, before] = sum.v as number[];
  const gap = Math.round((now - before) / 1e5) / 10; // in tr, one decimal
  const m = movers(period, keep, shops.length < 6 ? 2 : 5);
  const nameOf = new Map(shops.map((s) => [s.code, s.name.split(' · ').at(-1)!]));
  const list = (l: { code: string; change: number }[], none: string) => (
    <ul>
      {l.map((x) => (
        <li key={x.code}>
          <button type="button" className="hg-b" onClick={() => onOpen(x.code)} onPointerEnter={() => onPoint(x.code)} onPointerLeave={() => onPoint(null)} onFocus={() => onPoint(x.code)} onBlur={() => onPoint(null)}>
            <span>{x.code} {nameOf.get(x.code)}</span>
            <span className="hg-n">
              <Change share={x.change} />
            </span>
          </button>
        </li>
      ))}
      {l.length === 0 && (
        <li className="hg-lb" style={{ padding: '8px 10px' }}>
          {none}
        </li>
      )}
    </ul>
  );

  return (
    <section className="hg-duo">
      <div className="hg-card">
        <h2 className="hg-h">{name.title}</h2>
        <p className="hg-lb">
          Cùng số ngày, chỉ tính ngày chi nhánh có sổ thu ở cả hai bên
          {line.change !== null && line.matched < line.days && ` (${line.matched.toLocaleString('vi-VN')}/${line.days.toLocaleString('vi-VN')} ngày sổ)`}.
        </p>
        <div className="hg-tabs" role="group" aria-label="Chọn kỳ">
          {lines.map((l) => (
            <button key={l.key} type="button" aria-pressed={l.key === key} onClick={() => setKey(l.key)}>
              {PERIOD_NAME[l.key].tab}
              <span className="hg-n">
                <Change share={l.change} />
              </span>
            </button>
          ))}
        </div>
        <div className="hg-sum">
          <div>
            <span className="hg-lb">
              <i className="hg-sq" />
              {name.now}, {line.dates}
            </span>
            <span className="hg-n">{line.now === null ? '–' : moneyColumn(now)}</span>
          </div>
          {line.change !== null && (
            <>
              <div className="o">
                <span className="hg-lb">
                  <i className="hg-sq o" />
                  {name.before}, {line.datesBefore}
                </span>
                <span className="hg-n">{moneyColumn(before)}</span>
              </div>
              <div className="o">
                <span className="hg-lb">Chênh lệch</span>
                <span className="hg-n">
                  {gap > 0 ? '+' : gap < 0 ? '−' : ''}
                  {moneyColumn(Math.abs(now - before))}
                </span>
              </div>
            </>
          )}
        </div>
        {line.change === null ? (
          <p className="hg-say" style={{ padding: '24px 0' }}>
            {line.days ? `Chưa đủ sổ thu của ${name.before.toLowerCase()} để so sánh.` : `${name.now} chưa có sổ thu.`}
          </p>
        ) : (
          <PairBars pairs={bars} name={(i, w) => barName(key, bars[i], period.to, w)} tip={(i) => <BarTip b={bars[i]} year={period.to.slice(0, 4)} />} label={`${name.now} và ${name.before.toLowerCase()}. Dùng phím mũi tên để xem từng cột.`} />
        )}
      </div>
      <div className="hg-mv">
        <h3>Tăng nhiều nhất, {name.now.toLowerCase()}</h3>
        {list(m.up, line.change === null ? 'Chưa so sánh được.' : 'Không có chi nhánh nào tăng.')}
        <h3>Giảm nhiều nhất</h3>
        {list(m.down, line.change === null ? 'Chưa so sánh được.' : 'Không có chi nhánh nào giảm.')}
      </div>
    </section>
  );
}
