// Kết nối phần mềm: where data comes from, whether it came, and everything received so far. The technical part is folded.
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, App, Button, Card, Col, Collapse, DatePicker, Row, Space, Table, Tag, theme, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { go } from '../App';
import { api } from '../api';
import { KeysPanel } from '../sources/KeysPanel';
import { dayState, loadDays, recalculate, type DayState, type ReceivedDay } from '../sources/sources';

const FileDetailDrawer = lazy(() => import('../upload/FileDetailDrawer').then((m) => ({ default: m.FileDetailDrawer })));

type FileRow = { id: number; method: 'file' | 'api'; filename: string; uploadedAt: string; punches: number; errorsOpen: number };

const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const ICON: Record<DayState['kind'], string> = { full: '✓', partial: '⚠', none: '✕', closed: '–', waiting: '…' };
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const fmt = (d: string) => dayjs(d).format('DD/MM/YYYY');

export function SourcesPage() {
  const [days, setDays] = useState<ReceivedDay[]>([]);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [openFile, setOpenFile] = useState<number | null>(null);
  const [drawerUsed, setDrawerUsed] = useState(false);
  const today = vnToday();

  const load = useCallback(() => {
    Promise.all([loadDays(), api<FileRow[]>('/uploads?kind=attendance')])
      .then(([d, f]) => {
        setDays(d);
        setFiles(f);
        setErr(null);
      })
      .catch((e: Error) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const last = files[0]; // newest first
  const lastDay = days.findLast((d) => d.received > 0);

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3} style={{ marginTop: 0, marginBottom: 4 }}>
          Kết nối phần mềm
        </Typography.Title>
        <Typography.Text type="secondary">Dữ liệu đến từ đâu và đã về đủ chưa.</Typography.Text>
      </div>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}

      <Row gutter={[16, 16]}>
        <SourceCard name="Chấm công" status={loading || err ? null : last ? <Tag color="success">✓ Đang nhận</Tag> : <Tag color="warning">Chưa nhận gì</Tag>}>
          {last ? (
            <>
              Lần nhận gần nhất: {dayjs(last.uploadedAt).format('HH:mm DD/MM/YYYY')}, {last.method === 'api' ? 'máy tự gửi' : 'nhập file'}.
              <br />
              {lastDay ? `Có số liệu đến ngày ${fmt(lastDay.date)}.` : 'Không có số liệu trong 14 ngày gần đây.'}
            </>
          ) : (
            !loading && !err && 'Chưa nhập file nào.'
          )}{' '}
          <a onClick={() => go('upload')}>Nhập chấm công ›</a>
        </SourceCard>
        <SourceCard name="Bán hàng (KiotViet)" status={<Tag>Chưa kết nối</Tag>}>
          Cần tài khoản quản trị KiotViet của công ty. Số ở trang Kinh doanh đang là số mẫu.
        </SourceCard>
        <SourceCard name="Báo cáo chi nhánh" status={<Tag>Chưa kết nối</Tag>}>
          Cần chốt mẫu báo cáo mà các chi nhánh gửi mỗi ngày.
        </SourceCard>
      </Row>

      <Card size="small" title="Chấm công 14 ngày gần đây">
        <DayStrip days={days} today={today} />
      </Card>

      <Card size="small" title="Nhật ký nhận dữ liệu" extra={<Typography.Text type="secondary">bấm để xem</Typography.Text>}>
        <Table<FileRow>
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={files}
          scroll={{ x: 'max-content' }}
          pagination={{ defaultPageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
          locale={{ emptyText: 'Chưa nhận dữ liệu nào' }}
          onRow={(f) => ({
            onClick: () => {
              setDrawerUsed(true);
              setOpenFile(f.id);
            },
            style: { cursor: 'pointer' },
          })}
          columns={[
            { title: 'Lúc nhận', dataIndex: 'uploadedAt', render: (v: string) => dayjs(v).format('HH:mm DD/MM/YYYY') },
            { title: 'Cách gửi', dataIndex: 'method', render: (m: FileRow['method']) => (m === 'api' ? <Tag color="blue">Máy tự gửi</Tag> : <Tag>Nhập file</Tag>) },
            { title: 'Tên', dataIndex: 'filename', render: (v: string) => <a>{v}</a> },
            { title: 'Lượt chấm', dataIndex: 'punches', align: 'right' },
            {
              title: 'Cần xử lý',
              dataIndex: 'errorsOpen',
              align: 'right',
              render: (n: number, f) =>
                n ? (
                  <a
                    onClick={(e) => {
                      e.stopPropagation();
                      go('errors', `file=${f.id}`);
                    }}
                  >
                    <Tag color="red" style={{ cursor: 'pointer', marginInlineEnd: 0 }}>{n} ›</Tag>
                  </a>
                ) : (
                  0
                ),
            },
          ]}
        />
      </Card>

      <Collapse
        items={[
          {
            key: 'tech',
            label: 'Dành cho kỹ thuật viên',
            children: (
              <Space orientation="vertical" size={16} style={{ display: 'flex' }}>
                <Card size="small" title="Khoá cho máy chấm công tự gửi">
                  <KeysPanel />
                </Card>
                <Recalculate today={today} onDone={load} />
                <Card size="small" title="Kết nối KiotViet">
                  <Typography.Text type="secondary">
                    Chưa làm. Cần tên gian hàng, Client ID và Mã bảo mật, lấy ở KiotViet: Thiết lập → Thiết lập cửa hàng → Thiết lập kết nối API.
                  </Typography.Text>
                </Card>
              </Space>
            ),
          },
        ]}
      />

      {drawerUsed && (
        <Suspense fallback={null}>
          <FileDetailDrawer fileId={openFile} onClose={() => setOpenFile(null)} />
        </Suspense>
      )}
    </Space>
  );
}

function SourceCard({ name, status, children }: { name: string; status: ReactNode; children: ReactNode }) {
  return (
    <Col xs={24} md={8}>
      <Card size="small" style={{ height: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
          <Typography.Text strong>{name}</Typography.Text>
          {status}
        </div>
        <Typography.Text type="secondary">{children}</Typography.Text>
      </Card>
    </Col>
  );
}

/** One box per day, oldest first. Icon and words carry the meaning; colour only helps. */
function DayStrip({ days, today }: { days: ReceivedDay[]; today: string }) {
  const { token } = theme.useToken();
  const LOOK: Record<DayState['kind'], { color: string; background: string }> = {
    full: { color: token.colorSuccessText, background: token.colorSuccessBg },
    partial: { color: token.colorWarningText, background: token.colorWarningBg },
    none: { color: token.colorErrorText, background: token.colorErrorBg },
    closed: { color: token.colorTextSecondary, background: token.colorFillQuaternary },
    waiting: { color: token.colorTextSecondary, background: token.colorFillQuaternary },
  };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(62px, 1fr))', gap: 4, minHeight: 84 }}>
      {days.map((d) => {
        const s = dayState(d, today);
        const at = dayjs(d.date);
        return (
          <button
            key={d.date}
            type="button"
            title={`Xem chấm công ngày ${fmt(d.date)}`}
            onClick={() => go('attendance', `date=${d.date}`)}
            style={{ border: 'none', borderRadius: token.borderRadius, padding: '8px 4px', cursor: 'pointer', font: 'inherit', textAlign: 'center', ...LOOK[s.kind] }}
          >
            <span style={{ display: 'block', fontSize: 12, color: token.colorTextSecondary }}>
              {WEEKDAY[at.day()]} {at.format('DD/MM')}
            </span>
            <span aria-hidden style={{ display: 'block', fontWeight: 700 }}>{ICON[s.kind]}</span>
            <span style={{ display: 'block', fontSize: 12, lineHeight: 1.3 }}>{s.text}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Attendance is recalculated after every change; this is for when that step failed. */
function Recalculate({ today, onDone }: { today: string; onDone: () => void }) {
  const { message } = App.useApp();
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!range) return;
    setBusy(true);
    try {
      const r = await recalculate(range[0].format('YYYY-MM-DD'), range[1].format('YYYY-MM-DD'));
      message.success(`Đã tính lại chấm công từ ${fmt(r.from)} đến ${fmt(r.to)}.`, 5);
      onDone();
    } catch (e) {
      message.error(`Chưa tính lại được: ${(e as Error).message}`, 6);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card size="small" title="Tính lại số liệu">
      <Typography.Paragraph type="secondary">
        Bình thường hệ thống tự tính lại. Chỉ dùng khi có thông báo "chưa tính lại được" hoặc thấy số chưa cập nhật. Dữ liệu gốc không đổi.
      </Typography.Paragraph>
      <Space wrap>
        <DatePicker.RangePicker
          format="DD/MM/YYYY"
          placeholder={['Từ ngày', 'Đến ngày']}
          maxDate={dayjs(today)}
          value={range}
          onChange={(v) => setRange(v?.[0] && v[1] ? [v[0], v[1]] : null)}
        />
        <Button loading={busy} disabled={!range} onClick={() => void run()}>
          Tính lại
        </Button>
      </Space>
    </Card>
  );
}
