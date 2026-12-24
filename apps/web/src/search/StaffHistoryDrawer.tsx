// One person's days: summary on top, one row per work day (newest first).
import { useEffect, useState } from 'react';
import { Alert, Descriptions, Drawer, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import { api } from '../api';
import { nextText } from '../catalog/catalog';
import { Loading } from '../look/Look';
import { STATUS_COLOR, STATUS_LABEL, type StatusKey } from '../charts/palette';

/** no_data: the branch has not sent its file, so nobody knows if the person came. */
type Day = { date: string; status: StatusKey | 'no_data'; firstIn: string | null; lastOut: string | null; lateMin: number; earlyMin: number; missingOut: boolean };
type History = { staff: { id: number; code: string; name: string; branch: { code: string; name: string }; next: { date: string; branch: { code: string } } | null }; days: Day[] };
type Meta = { firstDate: string; lastDate: string } | null;

const DAYS = 14;

export function StaffHistoryDrawer({ staffId, onClose }: { staffId: number | null; onClose: () => void }) {
  const [data, setData] = useState<History | null>(null);
  const [range, setRange] = useState<[string, string] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (staffId === null) return;
    let stale = false;
    setData(null);
    setErr(null);
    (async () => {
      const meta = await api<Meta>('/dashboard/meta');
      if (!meta) return { range: null, hist: null };
      const from = dayjs(meta.lastDate).subtract(DAYS - 1, 'day');
      const r: [string, string] = [(from.isBefore(meta.firstDate) ? dayjs(meta.firstDate) : from).format('YYYY-MM-DD'), meta.lastDate];
      return { range: r, hist: await api<History>(`/staff/${staffId}/days?from=${r[0]}&to=${r[1]}`) };
    })()
      .then(({ range: r, hist }) => {
        if (stale) return;
        setRange(r);
        setData(hist);
        if (!hist) setErr('Chưa có số liệu tổng hợp.');
      })
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, [staffId]);

  const days = data?.days ?? [];
  const late = days.filter((d) => d.status === 'late');
  const noData = days.filter((d) => d.status === 'no_data').length;
  return (
    <Drawer
      zIndex={1010} // above the branch drawer it may be opened from
      open={staffId !== null}
      onClose={onClose}
      size="large"
      title={data ? `${data.staff.code} – ${data.staff.name}` : 'Lịch sử chấm công'}
    >
      {err && <Alert type="error" showIcon title={err} />}
      {!data && !err && <Loading />}
      {data && (
        <>
          <Descriptions size="small" column={{ xs: 1, sm: 2 }} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="Chi nhánh">
              {data.staff.branch.code} – {data.staff.branch.name}
              {data.staff.next && <div>{nextText(data.staff.next)}</div>}
            </Descriptions.Item>
            <Descriptions.Item label="Khoảng">
              {range ? `${dayjs(range[0]).format('DD/MM')} → ${dayjs(range[1]).format('DD/MM/YYYY')}` : ''} ({days.length - noData} ngày làm{noData > 0 && `, ${noData} ngày chưa có dữ liệu`})
            </Descriptions.Item>
            <Descriptions.Item label="Đi trễ">
              {late.length} lần{late.length ? `, tổng ${late.reduce((a, d) => a + d.lateMin, 0)} phút` : ''}
              {range && (
                // Same window as "Cần chú ý" on Tổng quan (the last day and the 6 before), so the two numbers can be compared.
                <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                  7 ngày gần nhất: {late.filter((d) => d.date >= dayjs(range[1]).subtract(6, 'day').format('YYYY-MM-DD')).length} lần
                </Typography.Text>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Vắng · Về sớm · Thiếu giờ ra">
              {days.filter((d) => d.status === 'absent').length} · {days.filter((d) => d.earlyMin > 0).length} ·{' '}
              {days.filter((d) => d.missingOut).length}
            </Descriptions.Item>
          </Descriptions>
          <Table
            size="small"
            rowKey="date"
            dataSource={days}
            pagination={false}
            columns={[
              {
                title: 'Ngày',
                dataIndex: 'date',
                render: (v: string) => (
                  <span>
                    {dayjs(v).format('DD/MM')} <Typography.Text type="secondary">{dayjs(v).locale('vi').format('dd')}</Typography.Text>
                  </span>
                ),
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                render: (s: Day['status']) => s === 'no_data' ? <Typography.Text type="secondary">Chưa có dữ liệu</Typography.Text> : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 4, background: STATUS_COLOR[s] }} />
                    {STATUS_LABEL[s]}
                  </span>
                ),
              },
              { title: 'Vào', dataIndex: 'firstIn', render: (v: string | null) => v ?? '—' },
              { title: 'Ra', key: 'out', render: (_: unknown, d: Day) => (d.missingOut ? <Tag color="warning">Thiếu</Tag> : (d.lastOut ?? '—')) },
              { title: 'Trễ', dataIndex: 'lateMin', align: 'right', render: (v: number) => (v ? `${v} phút` : '') },
              { title: 'Về sớm', dataIndex: 'earlyMin', align: 'right', render: (v: number) => (v ? `${v} phút` : '') },
            ]}
          />
        </>
      )}
    </Drawer>
  );
}
