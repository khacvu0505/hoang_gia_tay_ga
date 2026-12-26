// Chấm công, view "Tháng": one line per person, for the Kế toán. Helping at another branch counts for the person and is named.
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, App, Button, DatePicker, Empty, Select, Table } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { api } from '../api';
import { useAttendanceVersion } from '../attendance';
import { Loading, Page, PageHead } from '../look/Look';
import { StaffLink } from '../search/staffLink';
import { StaffSearch } from '../search/StaffSearch';
import { addressOf, fold, foldSearch } from '../text';
import type { Meta } from './attendanceDay';
import { awayText, dayRanges, monthLabel, monthSheets, vnNumber, type MonthData, type MonthPerson } from './month';

type Branch = { id: number; code: string; name: string };
type Props = { meta: NonNullable<Meta>; first?: string; /** Từng ngày | Bảng công tháng */ views: ReactNode };
const count = (n: number) => (n ? vnNumber(n) : '');

export function MonthReport({ meta, first, views }: Props) {
  const { message } = App.useApp();
  const [month, setMonth] = useState(first ?? meta.lastDate.slice(0, 7));
  const [branchId, setBranchId] = useState<number | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [data, setData] = useState<MonthData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const version = useAttendanceVersion(); // a day was changed in somebody's list
  useEffect(() => void api<Branch[]>('/branches').then(setBranches, () => undefined), []); // without it the whole company still shows
  useEffect(() => {
    let stale = false;
    setData(null);
    setErr(null);
    api<MonthData>(`/dashboard/month?month=${month}${branchId ? `&branchId=${branchId}` : ''}`)
      .then((d) => !stale && setData(d))
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, [month, branchId, version]);

  const branch = branches.find((b) => b.id === branchId);
  async function excel() {
    setBusy(true);
    try {
      const { toXlsx, download } = await import('../sales/xlsx');
      download(`cham-cong-${month}${branch ? `-${branch.code}` : ''}.xlsx`, toXlsx(monthSheets(data!, branch ? `${branch.code} ${branch.name}` : 'tất cả chi nhánh')));
      message.success('Đã tải file Excel.');
    } catch (e) {
      message.error(`Chưa xuất được: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }
  const outside = (d: Dayjs) => d.isBefore(meta.firstDate, 'month') || d.isAfter(meta.lastDate, 'month');
  const number = (title: string, key: 'off' | 'half' | 'late' | 'absent') => ({ title, dataIndex: key, align: 'right' as const, sorter: (a: MonthPerson, b: MonthPerson) => a[key] - b[key], render: count });

  return (
    <Page ready={data !== null}>
      <PageHead
        title="Chấm công"
        actions={
          <>
            {views}
            <DatePicker aria-label="Tháng xem" prefix="Tháng" picker="month" allowClear={false} format="MM/YYYY" value={dayjs(`${month}-01`)} disabledDate={outside} onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))} style={{ height: 44, width: 170 }} />
            <Select aria-label="Chi nhánh" showSearch={foldSearch} value={branchId ?? 0} onChange={(v: number) => setBranchId(v || null)} style={{ width: 290, maxWidth: '100%', height: 44 }} options={[{ value: 0, label: 'Tất cả chi nhánh' }, ...branches.map((b) => ({ value: b.id, label: `${b.code} – ${addressOf(b.name)}` }))]} />
            <Button icon={<DownloadOutlined />} loading={busy} disabled={!data?.people.length} onClick={() => void excel()} style={{ height: 44 }}>
              Xuất Excel
            </Button>
          </>
        }
      >
        Tháng {monthLabel(month)}. Công: cả ngày là 1, nửa ngày là 0,5, đã gồm ngày làm ở chi nhánh khác.
      </PageHead>
      <StaffSearch month={month} />
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}
      {!data && !err && <Loading />}
      {data && data.people.length === 0 && (
        <section className="hg-panel" style={{ padding: 32 }}>
          <Empty description={`Tháng ${monthLabel(month)} chưa có số liệu.`} />
        </section>
      )}
      {data && data.people.length > 0 && (
        <>
          {data.emptyDays.length > 0 && <Alert type="warning" showIcon title={`Chưa có dữ liệu ngày ${dayRanges(data.emptyDays)}. Những ngày này không tính là vắng.`} />}
          <section className="hg-card">
            <Table<MonthPerson>
              size="small"
              rowKey="staffId"
              dataSource={data.people}
              scroll={{ x: 'max-content' }}
              pagination={{ defaultPageSize: 50, hideOnSinglePage: true, showSizeChanger: false, showTotal: (t) => `${t} người` }}
              columns={[
                {
                  title: 'Nhân viên',
                  key: 'name',
                  sorter: (a, b) => fold(a.name).localeCompare(fold(b.name)),
                  render: (_, p) => (
                    <>
                      <StaffLink id={p.staffId} month={month}>{p.name}</StaffLink>
                      <div className="hg-lb">{p.code}{p.noData > 0 && `, ${p.noData} ngày chưa có dữ liệu`}</div>
                    </>
                  ),
                },
                ...(branchId === null ? [{ title: 'Chi nhánh', dataIndex: 'branches' }] : []),
                { title: 'Công', dataIndex: 'work', align: 'right', sorter: (a, b) => a.work - b.work, render: (n: number) => <b>{vnNumber(n)}</b> },
                { title: 'Ở chi nhánh khác', key: 'away', align: 'right', sorter: (a, b) => a.away - b.away, render: (_, p) => awayText(p) },
                number('Nghỉ', 'off'),
                number('Nửa ngày', 'half'),
                number('Trễ', 'late'),
                number('Vắng', 'absent'),
              ]}
            />
          </section>
          {data.helpers.length > 0 && (
            <section className="hg-card">
              <h2 className="hg-h">Người chi nhánh khác tới hỗ trợ</h2>
              <p className="hg-lb" style={{ marginBottom: 8 }}>Công của họ tính ở chi nhánh của họ, không cộng vào bảng trên.</p>
              {data.helpers.map((h) => (
                <div key={h.staffId} style={{ padding: '6px 0' }}>
                  <StaffLink id={h.staffId} month={month}>{h.name}</StaffLink> ({h.branch}): {vnNumber(h.days)} công
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </Page>
  );
}
