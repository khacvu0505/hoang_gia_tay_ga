// The month is already there: what this file changes, person by person, then a yes. The worst first: people who lose their công.
import { useEffect, type ReactNode } from 'react';
import { Alert, Button, Space, Typography } from 'antd';
import { dayRanges } from '../dashboard/month';
import { changeColor, compareGroups, monthText, workOf, type MonthChange } from './month';

const num = (n: number) => n.toLocaleString('vi-VN');
const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

type Props = { month: string; file: string; changes: MonthChange[]; busy: boolean; problem: ReactNode; onYes: () => void; onBack: () => void; /** The grid with the changed days marked. */ children: ReactNode };

export function MonthCompare({ month, file, changes, busy, problem, onYes, onBack, children }: Props) {
  useEffect(() => void window.scrollTo({ top: 0 }), []); // void: newer Chrome gives back a promise, which React takes for a clean-up
  const { removed, edited, added, filled } = compareGroups(changes);
  const same = changes.length === 0;
  return (
    <Space orientation="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Typography.Text strong style={{ fontSize: 16 }}>
          {same ? `File này giống bảng công tháng ${monthText(month)} đang có` : `Tháng ${monthText(month)} đã có bảng công. File này sẽ thay đổi:`}
        </Typography.Text>
        <br />
        <Typography.Text type="secondary">{file}</Typography.Text>
      </div>

      {removed.length > 0 && (
        <Alert
          type="error"
          showIcon
          style={{ background: changeColor({ from: '1', to: null }) }}
          title={`${num(removed.length)} người không có trong file này, sẽ bị xóa công tháng ${monthText(month)}`}
          description={
            <>
              <div style={{ margin: '4px 0 8px' }}>Nếu bạn chỉ gửi vài dòng đã sửa thì hãy quay lại và gửi cả bảng.</div>
              {removed.map((c) => <div key={c.staffId}><b>{c.name}</b>: mất {num(workOf(c.days, 'from'))} công</div>)}
            </>
          }
        />
      )}

      {edited.length > 0 && (
        <Group title={`Sửa ngày công: ${num(edited.length)} người`}>
          {edited.map((c) => (
            <Person key={c.staffId} name={c.name}>
              {c.days.map((d) => (
                <Chip key={d.date} color={changeColor(d)}>
                  {dm(d.date)}: <s>{d.from}</s> → <b>{d.to ?? 'bỏ trống'}</b>
                </Chip>
              ))}
            </Person>
          ))}
        </Group>
      )}

      {added.length > 0 && (
        <Group title={`Thêm người: ${num(added.length)} người`}>
          {added.map((c) => (
            <Person key={c.staffId} name={c.name}>
              <Chip color={changeColor({ from: null, to: '1' })}>+{num(workOf(c.days, 'to'))} công, ngày {dayRanges(c.days.map((d) => d.date))}</Chip>
            </Person>
          ))}
        </Group>
      )}

      {filled.map((g) => (
        <Group key={g.days} title={`Thêm ngày ${g.days}: ${num(g.names.length)} người`}>
          <Typography.Text type="secondary">{g.names.join(', ')}</Typography.Text>
        </Group>
      ))}

      {!same && children}
      {problem}
      <Space wrap>
        <Button type="primary" size="large" danger={removed.length > 0} loading={busy} onClick={onYes}>
          {removed.length ? `Xóa công của ${num(removed.length)} người và thay bảng` : same ? 'Vẫn lưu lại' : 'Duyệt, thay bảng cũ'}
        </Button>
        <Button size="large" disabled={busy} onClick={onBack}>Quay lại, giữ bảng cũ</Button>
      </Space>
    </Space>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <Typography.Text strong>{title}</Typography.Text>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>{children}</div>
    </div>
  );
}

const Chip = ({ color, children }: { color: string; children: ReactNode }) => <span style={{ background: color, borderRadius: 6, padding: '3px 8px' }}>{children}</span>;

function Person({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px' }}>
      <span style={{ flex: '0 0 220px' }}>{name}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, flex: '1 1 240px' }}>{children}</div>
    </div>
  );
}
