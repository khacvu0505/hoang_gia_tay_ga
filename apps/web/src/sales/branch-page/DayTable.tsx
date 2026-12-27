import { useState } from 'react';
import { Table } from 'antd';
import dayjs from 'dayjs';
import type { DayLine } from '../branch';
import { vndExact } from '../sales';
import { dm, WEEKDAY_SHORT } from '../view';
import { Fold, ROWS } from './Fold';

/** Every day of the month or of the chosen days, the newest first. `whole`: all rows at once. */
export function DayTable({ lines, onDay, whole }: { lines: DayLine[]; onDay: (d: string) => void; whole?: boolean }) {
  const [more, setOpen] = useState(false);
  const open = whole || more;
  return (
    <div>
      <p className="hg-lb" style={{ margin: '0 0 8px' }}>
        Bấm vào ngày để xem hóa đơn của ngày đó.
      </p>
      <Table<DayLine>
        size="small"
        rowKey="date"
        dataSource={open ? lines : lines.slice(0, ROWS)}
        pagination={false}
        onRow={(l) => ({ onClick: () => onDay(l.date), style: { cursor: 'pointer' } })}
        columns={[
          {
            title: 'Ngày',
            key: 'date',
            render: (_, l) => (
              <button type="button" className="hg-b hg-name" style={{ whiteSpace: 'nowrap' }}>
                {WEEKDAY_SHORT[dayjs(l.date).day()]} {dm(l.date)}
              </button>
            ),
          },
          { title: 'Doanh thu', key: 'now', align: 'right', render: (_, l) => (l.revenue === null ? <span className="hg-lb">{l.state === 'waits' ? 'Chờ duyệt' : 'Chưa có sổ thu'}</span> : <>{vndExact(l.revenue)}{(l.visits !== null || l.waiting > 0) && <span className="hg-lb hg-only-phone">{[l.visits !== null && `${l.visits} lượt khách`, l.waiting > 0 && `chờ duyệt ${vndExact(l.waiting)}`].filter(Boolean).join(', ')}</span>}</>) },
          { title: 'Lượt khách', key: 'visits', align: 'right', responsive: ['md'], render: (_, l) => l.visits ?? '–' },
          ...(lines.some((l) => l.waiting > 0) ? [{ title: 'Đang chờ duyệt', key: 'waiting', align: 'right' as const, responsive: ['md' as const], render: (_: unknown, l: DayLine) => (l.waiting ? vndExact(l.waiting) : '–') }] : []),
        ]}
      />
      {!whole && <Fold all={lines.length} open={open} onOpen={setOpen} name="ngày" />}
    </div>
  );
}
