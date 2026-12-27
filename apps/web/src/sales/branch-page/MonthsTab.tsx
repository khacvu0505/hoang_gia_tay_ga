// "Theo tháng" of a branch: twelve months next to the same months a year before.
import { useState, type ReactNode } from 'react';
import { Alert, Table } from 'antd';
import { PairBars } from '../../charts/PairBars';
import { Change } from '../../look/Look';
import { GhostRows } from '../../look/Waiting';
import { type MonthLine, monthLines, monthName } from '../branch';
import { range } from '../compare';
import { money, vndExact } from '../sales';
import { Fold, ROWS } from './Fold';
import type { Months } from './types';

export function MonthsTab({ months, month, onMonth }: { months: Months; month: string | null; onMonth: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  if (months.err) return <Alert type="error" showIcon title={`Không tải được các tháng: ${months.err}`} />;
  if (!months.data) return <GhostRows />;
  const lines = monthLines(months.data.months);
  const rows = [...lines].reverse();
  const year = lines.at(-1)?.month.slice(0, 4) ?? '';
  const tip = (i: number): ReactNode => {
    const l = lines[i];
    return (
      <>
        <div className="r">
          <b>{range(l.bar.from, l.bar.to, year)}</b>
          <Change share={l.change} />
        </div>
        <div className="r">
          <b>{l.total === null ? 'chưa có sổ thu' : money(l.now)}</b>
          <span>{l.before === null ? 'chưa đủ số liệu năm trước' : `năm trước ${money(l.before)}`}</span>
        </div>
      </>
    );
  };
  return (
    <div className="sl-stack">
      <div>
        <div className="hg-lg" style={{ margin: '0 0 4px' }}>
          <span>
            <i className="hg-sq" />
            12 tháng gần nhất
          </span>
          <span>
            <i className="hg-sq o" />
            Cùng tháng năm trước
          </span>
        </div>
        {lines.length > 0 && (
          <PairBars pairs={lines.map((l) => ({ now: l.now, before: l.before ?? 0 }))} name={(i, w) => `${w < 44 ? '' : 'Th'}${Number(lines[i].month.slice(5))}`} tip={tip} label="Doanh thu 12 tháng gần nhất và cùng tháng năm trước. Dùng phím mũi tên để xem từng tháng." />
        )}
      </div>
      <div>
        <p className="hg-lb" style={{ margin: '0 0 8px' }}>
          So cùng số ngày, chỉ tính ngày có sổ thu ở cả hai năm. Bấm vào tháng để mở.
        </p>
        <Table<MonthLine>
          size="small"
          rowKey="month"
          dataSource={open ? rows : rows.slice(0, ROWS)}
          pagination={false}
          onRow={(l) => (l.total === null ? {} : { onClick: () => onMonth(l.month), style: { cursor: 'pointer' } })}
          columns={[
            {
              title: 'Tháng',
              key: 'month',
              render: (_, l) =>
                l.total === null ? (
                  monthName(l.month)
                ) : (
                  <button type="button" className="hg-b hg-name" aria-current={l.month === month || undefined}>
                    {l.month === month ? <b>{monthName(l.month)}</b> : monthName(l.month)}
                  </button>
                ),
            },
            { title: 'Doanh thu', key: 'now', align: 'right', render: (_, l) => (l.total === null ? <span className="hg-lb">Chưa có sổ thu</span> : <>{vndExact(l.total)}{l.before !== null && <span className="hg-lb hg-only-phone">năm trước {vndExact(l.before)}</span>}</>) },
            { title: 'Cùng tháng năm trước', key: 'before', align: 'right', responsive: ['md'], render: (_, l) => <span style={{ color: 'var(--ink2)' }}>{l.before === null ? '–' : vndExact(l.before)}</span> },
            { title: 'Tăng, giảm', key: 'change', align: 'right', render: (_, l) => <Change share={l.change} /> },
          ]}
        />
        <Fold all={rows.length} open={open} onOpen={setOpen} name="tháng" />
      </div>
    </div>
  );
}
