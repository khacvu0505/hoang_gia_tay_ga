// In the box on top (PayTop): where this month stands, and the one thing to do next.
// What has to be done stands out (a tinted row with the main button); what is only good to know is small and grey below.
import type { ReactNode } from 'react';
import { Button } from 'antd';
import { CalendarOutlined, CheckCircleOutlined, ClockCircleOutlined, InfoCircleOutlined, UploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { monthLabel } from '../dashboard/month';
import { type Next, nextOf, type PayBook, type PayRow, wholeMonth } from './pay';

const FEW = 4;
const ICON: Record<Next['todo'][number]['key'], ReactNode> = { fine: <ClockCircleOutlined />, attendance: <CalendarOutlined />, upload: <UploadOutlined /> };
export type Do = { file: () => void; quick: () => void; rule: () => void; extra: () => void; full: () => void; close: () => void; reopen: (() => void) | null; person: (staffId: number) => void };

export function NextStep({ book, busy, on, company }: { book: PayBook; busy: boolean; on: Do; /** The numbers above are of one brand or branch: say that this is not. */ company: boolean }) {
  const { state, todo, notes } = nextOf(book);
  const month = monthLabel(book.month);
  const names = (people: PayRow[]) => people.length > 0 && (
    <>
      {' '}
      {people.slice(0, FEW).map((r, i) => <span key={r.staffId}>{i > 0 && ', '}<button type="button" className="hg-b hg-name" style={{ minHeight: 32 }} onClick={() => on.person(r.staffId)}>{r.name}</button></span>)}
      {people.length > FEW && ` và ${people.length - FEW} người khác`}
    </>
  );
  const fix: Partial<Record<string, [string, () => void]>> = {
    fine: ['Đặt mức phạt', on.rule],
    attendance: wholeMonth(book).length > 0 ? ['Tính đủ công', on.full] : undefined,
    extra: ['Chọn người được miễn', on.extra],
    copied: ['Nhập tạm ứng, thưởng', on.quick],
    upload: ['Nhập chấm công', () => { window.location.hash = '#/upload'; }],
  };
  // One main button in the box: the one of the first thing to do.
  const button = (key: string, main = false) => fix[key] && <Button type={main ? 'primary' : 'default'} style={{ height: 44 }} onClick={fix[key][1]}>{fix[key][0]}</Button>;
  const done = <CheckCircleOutlined className="ok" />;

  const [title, more, action]: [ReactNode, ReactNode, ReactNode] = {
    closed: [
      <>{done}{book.closed?.by} đã chốt lương tháng {month} ngày {dayjs(book.closed?.at).format('DD/MM/YYYY')}</>,
      'Sửa chấm công không làm đổi số ở đây nữa. Giờ có thể xuất Excel hoặc in phiếu lương.',
      on.reopen && <Button loading={busy} style={{ height: 44 }} onClick={on.reopen}>Mở lại</Button>,
    ],
    empty: [`Tháng ${month} chưa có lương của ai`, 'Nhập bảng lương Excel đang có, hoặc bấm tên từng người để gõ.', <Button type="primary" style={{ height: 44 }} onClick={on.file}>Nhập từ file</Button>],
    running: [null, null, null], // the tag beside the amount says so
    todo: [`Còn ${todo.length} việc trước khi chốt lương tháng ${month}`, null, null],
    ready: [<>{done}Lương tháng {month} đã đủ số, có thể chốt</>, null, <Button type="primary" loading={busy} style={{ height: 44 }} onClick={on.close}>Chốt lương</Button>],
  }[state] as [ReactNode, ReactNode, ReactNode];

  if (!title && !todo.length && !notes.length) return null;
  return (
    <div className="hg-next" role="group" aria-label="Việc cần làm tiếp">
      {company && <p className="hg-lb">Việc của cả công ty</p>}
      {title && (
        <div className="head">
          <div><h2>{title}</h2>{more && <p className="hg-lb">{more}</p>}</div>
          {action}
        </div>
      )}
      {todo.length > 0 && (
        <ul className="todo">
          {todo.map((t, i) => (
            <li key={t.key}>
              {ICON[t.key]}
              <div><b>{t.text}</b><span className="hg-lb">{t.why}{names(t.people)}</span></div>
              {button(t.key, i === 0)}
            </li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <ul className="notes">
          {notes.map((n) => <li key={n.key}><InfoCircleOutlined /><div>{n.text}{names(n.people)}</div>{button(n.key)}</li>)}
        </ul>
      )}
    </div>
  );
}
