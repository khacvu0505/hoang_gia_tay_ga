// The window in the middle with one person's days: summary on top, one row per work day (newest first). Opened from any page.
import { useEffect, useMemo, useState } from 'react';
import { Alert, App, Button, Descriptions, Grid, Modal, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import { api } from '../api';
import { attendanceChanged } from '../attendance';
import { nextText } from '../catalog/catalog';
import { GhostRows } from '../look/Waiting';
import { STATUS_COLOR, STATUS_LABEL, type StatusKey } from '../charts/palette';
import { dayRanges, placesOf, vnNumber } from '../dashboard/month';
import { ONLY_LOOK } from '../overview/ItemsWindow';
import { addressOf } from '../text';
import { awayOf, newestFrom, type Day } from './day';
import { DayForm } from './DayForm';

type History = { staff: { id: number; code: string; name: string; branch: { code: string; name: string }; next: { date: string; branch: { code: string } } | null }; days: Day[] };
type Meta = { firstDate: string; lastDate: string } | null;

/** Without an hour nobody can say "on time": the bảng công only says that the person came. */
const dayLabel = (d: Day, s: StatusKey) =>
  d.mark === 'half' ? 'Nửa ngày' : s === 'on_time' && d.mark === 'full' && !d.firstIn ? 'Có đi làm' : STATUS_LABEL[s];

export function StaffHistoryWindow({ staffId, month, onClose }: { staffId: number | null; /** YYYY-MM: that month instead of the newest days. */ month?: string; onClose: () => void }) {
  const [data, setData] = useState<History | null>(null);
  const [range, setRange] = useState<[string, string] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // the day with the form open
  const [branches, setBranches] = useState<{ code: string; name: string }[]>([]);
  const { message } = App.useApp();
  useEffect(() => void api<{ code: string; name: string }[]>('/branches').then(setBranches, () => undefined), []); // without it the codes still show
  const streets = useMemo(() => new Map(branches.map((b) => [b.code, addressOf(b.name)])), [branches]);
  const wide = Grid.useBreakpoint().md ?? true; // on a phone the minutes go under the status, so that "Sửa" fits

  useEffect(() => {
    if (staffId === null) return;
    let stale = false;
    setData(null);
    setErr(null);
    setEditing(null);
    (async () => {
      const meta = await api<Meta>('/dashboard/meta');
      if (!meta) return { range: null, hist: null };
      const from = newestFrom(meta.lastDate);
      const end = month && dayjs(`${month}-01`).endOf('month').format('YYYY-MM-DD');
      const r: [string, string] = month && end ? [`${month}-01`, end < meta.lastDate ? end : meta.lastDate] : [from < meta.firstDate ? meta.firstDate : from, meta.lastDate];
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
  }, [staffId, month]);

  async function saved(text: string) {
    setEditing(null);
    void message.success(text);
    attendanceChanged();
    try {
      setData(await api<History>(`/staff/${staffId}/days?from=${range![0]}&to=${range![1]}`));
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const days = data?.days ?? [];
  const late = days.filter((d) => d.status === 'late');
  const noData = days.filter((d) => d.status === 'no_data').length;
  const off = days.filter((d) => d.status === 'off').length;
  const absent = days.filter((d) => d.status === 'absent').length;
  const early = days.filter((d) => d.earlyMin > 0).length;
  const noOut = days.filter((d) => d.missingOut).length;
  const away = awayOf(days);
  return (
    <Modal
      zIndex={1010} // above the window with people it may be opened from
      open={staffId !== null}
      onCancel={onClose}
      footer={null}
      width={760}
      rootClassName="cc-person"
      destroyOnHidden
      mask={editing ? { closable: false } : ONLY_LOOK} // a click beside must not throw away what is being typed
      title={data ? `${data.staff.code} – ${data.staff.name}` : 'Lịch sử chấm công'}
    >
      {err && <Alert type="error" showIcon title={err} />}
      {!data && !err && <GhostRows n={12} />}
      {data && (
        <>
          <Descriptions size="small" column={{ xs: 1, sm: 2 }} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="Chi nhánh">
              {data.staff.branch.code} – {data.staff.branch.name}
              {data.staff.next && <div>{nextText(data.staff.next)}</div>}
            </Descriptions.Item>
            <Descriptions.Item label="Thời gian">
              {range ? `${dayjs(range[0]).format('DD/MM')} → ${dayjs(range[1]).format('DD/MM/YYYY')}` : ''} (đi làm {days.length - noData - off - absent} ngày{off > 0 && `, nghỉ ${off} ngày`}{noData > 0 && `, ${noData} ngày chưa có dữ liệu`})
            </Descriptions.Item>
            <Descriptions.Item label="Đi trễ">
              {late.length} lần{late.length ? `, tổng ${late.reduce((a, d) => a + d.lateMin, 0)} phút` : ''}
              {range && !month && (
                // Same window as "Cần chú ý" on Tổng quan (the last day and the 6 before), so the two numbers can be compared.
                <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                  7 ngày gần nhất: {late.filter((d) => d.date >= dayjs(range[1]).subtract(6, 'day').format('YYYY-MM-DD')).length} lần
                </Typography.Text>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Vắng, về sớm">
              {[absent && `Vắng ${absent} ngày`, early && `về sớm ${early} lần`, noOut && `không chấm ra ${noOut} lần`].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) || 'Không có'}
            </Descriptions.Item>
            {away.length > 0 && (
              <Descriptions.Item label="Làm ở chi nhánh khác" span={{ xs: 1, sm: 2 }}>
                {away.map((a) => <div key={a.code}><b>{vnNumber(a.days)} ngày</b> ở {placesOf(a.code, streets)}, <span style={{ whiteSpace: 'nowrap' }}>{dayRanges(a.dates)}</span></div>)}
              </Descriptions.Item>
            )}
          </Descriptions>
          <Table
            size="small"
            rowClassName={(d) => (!wide && d.at ? 'hg-away' : '')}
            rowKey="date"
            dataSource={days}
            pagination={false}
            expandable={{
              showExpandColumn: false,
              expandedRowKeys: editing ? [editing] : [],
              // the table keeps a closed row on the page: without the check its form would come back as it was left
              expandedRowRender: (d) => editing === d.date && <DayForm key={d.date} staffId={data.staff.id} day={d} onDone={(text) => void saved(text)} onCancel={() => setEditing(null)} />,
            }}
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
                render: (s: Day['status'], d: Day) => s === 'no_data' ? <Typography.Text type="secondary">Chưa có dữ liệu</Typography.Text> : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 4, flexShrink: 0, background: STATUS_COLOR[s] }} />
                    <span>
                      {dayLabel(d, s)}
                      {!wide && d.lateMin > 0 && <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{d.lateMin} phút</Typography.Text>}
                      {!wide && d.earlyMin > 0 && <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>về sớm {d.earlyMin} phút</Typography.Text>}
                      {!wide && d.at && <span className="hg-at">ở {placesOf(d.at, streets)}</span>}
                      {d.mark === 'off' && s !== 'off' && <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>bảng công ghi nghỉ</Typography.Text>}
                      {d.edited && <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>đã sửa</Typography.Text>}
                    </span>
                  </span>
                ),
              },
              // Only for someone who helped out: for everybody else it would be the same street on every line.
              { title: 'Làm ở', key: 'at', hidden: !wide || away.length === 0, render: (_: unknown, d: Day) => d.at ? <b style={{ fontWeight: 600 }}>{placesOf(d.at, streets)}</b> : d.firstIn || d.lastOut || d.mark === 'full' || d.mark === 'half' ? <Typography.Text type="secondary">{placesOf(d.home, streets)}</Typography.Text> : null },
              { title: 'Vào', dataIndex: 'firstIn', render: (v: string | null) => v ?? '—' },
              { title: 'Ra', key: 'out', render: (_: unknown, d: Day) => (d.missingOut ? <Tag color="warning" style={{ whiteSpace: 'normal' }}>Không chấm</Tag> : (d.lastOut ?? '—')) },
              { title: 'Trễ', dataIndex: 'lateMin', hidden: !wide, align: 'right', render: (v: number) => (v ? `${v} phút` : '') },
              { title: 'Về sớm', dataIndex: 'earlyMin', hidden: !wide, align: 'right', render: (v: number) => (v ? `${v} phút` : '') },
              { title: '', key: 'edit', align: 'right', render: (_: unknown, d: Day) => <Button aria-label={`Sửa ngày ${dayjs(d.date).format('DD/MM')}`} aria-expanded={editing === d.date} type="link" style={{ paddingInline: 8 }} onClick={() => setEditing(editing === d.date ? null : d.date)}>Sửa</Button> },
            ]}
          />
        </>
      )}
    </Modal>
  );
}
