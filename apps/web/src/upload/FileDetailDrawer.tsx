// One uploaded file: what it added, which days and branches it covers, and its rows exactly as uploaded, each with
// what happened to it (imported, or an error row and how that error was handled). Read-only.
import { useEffect, useState } from 'react';
import { Alert, Descriptions, Drawer, Grid, Segmented, Space, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { go } from '../App';
import { api, REASON_LABEL } from '../api';
import { type PhoneColumn, phoneRows } from '../look/phoneRows';
import { workText } from './month';

export type FileDetail = {
  id: number;
  kind: string;
  filename: string;
  uploadedAt: string;
  rows: number;
  punches: number;
  errors: { open: number; fixed: number; ignored: number };
  days: { from: string; to: string } | null;
  staff: number;
  branches: { code: string; name: string; punches: number }[];
  marks?: { total: number; work: number; elsewhere: number; off: number } | null; // a bảng công tháng
};
type RawRow = { rowNo: number; payload: Record<string, string>; status: 'imported' | 'open' | 'fixed' | 'ignored'; reason: string | null };

const PAGE = 50;
const fmt = (d: string) => dayjs(d).format('DD/MM/YYYY');
const STATUS: Record<RawRow['status'], { color: string; text: string }> = {
  imported: { color: 'success', text: '✓ Đã nhận' },
  open: { color: 'error', text: 'Cần xử lý' },
  fixed: { color: 'processing', text: 'Đã sửa' },
  ignored: { color: 'default', text: 'Bỏ qua' },
};

export function FileDetailDrawer({ fileId, onClose }: { fileId: number | null; onClose: () => void }) {
  const wide = Grid.useBreakpoint().md;
  const [detail, setDetail] = useState<FileDetail | null>(null);
  const [rows, setRows] = useState<{ total: number; rows: RawRow[] } | null>(null);
  const [page, setPage] = useState(1);
  const [only, setOnly] = useState<'all' | 'errors'>('all');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setDetail(null);
    setPage(1);
    setOnly('all');
    setErr(null);
    if (fileId === null) return;
    let stale = false;
    api<FileDetail>(`/uploads/${fileId}`)
      .then((d) => !stale && setDetail(d))
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, [fileId]);

  useEffect(() => {
    setRows(null);
    if (fileId === null) return;
    let stale = false;
    const q = `offset=${(page - 1) * PAGE}&limit=${PAGE}${only === 'errors' ? '&only=errors' : ''}`;
    api<{ total: number; rows: RawRow[] }>(`/uploads/${fileId}/rows?${q}`)
      .then((r) => !stale && setRows(r))
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, [fileId, page, only]);

  const columns = rows?.rows[0] ? Object.keys(rows.rows[0].payload) : [];
  const marks = detail?.marks;
  const rowNo: PhoneColumn<RawRow> = { phone: ['left', 'Dòng'], title: 'Dòng', dataIndex: 'rowNo', width: 64, align: 'right' };
  const values = columns.map((c): PhoneColumn<RawRow> => ({ phone: ['wide', c], title: c, key: c, render: (_, r) => r.payload[c] ?? '' }));
  const result: PhoneColumn<RawRow> = {
    phone: 'right',
    title: 'Kết quả',
    key: 'status',
    render: (_, r) => (
      <Tag color={STATUS[r.status].color} style={{ marginInlineEnd: 0 }}>
        {STATUS[r.status].text}
        {r.reason ? `: ${REASON_LABEL[r.reason] ?? r.reason}` : ''}
      </Tag>
    ),
  };
  const errorsTotal = detail ? detail.errors.open + detail.errors.fixed + detail.errors.ignored : 0;

  return (
    <Drawer
      open={fileId !== null}
      onClose={onClose}
      size={wide ? 760 : '100%'}
      destroyOnHidden
      title={detail?.filename ?? 'File chấm công'}
    >
      {err && <Alert type="error" showIcon title={`Không tải được: ${err}`} style={{ marginBottom: 16 }} />}
      <Space orientation="vertical" size={20} style={{ width: '100%' }}>
        <Descriptions size="small" bordered column={1} styles={{ label: { width: wide ? 170 : 112 } }}>
          <Descriptions.Item label="Lúc nhập">{detail ? dayjs(detail.uploadedAt).format('HH:mm DD/MM/YYYY') : '…'}</Descriptions.Item>
          <Descriptions.Item label="Ngày chấm công">
            {detail ? (detail.days ? `${fmt(detail.days.from)} → ${fmt(detail.days.to)}` : marks ? 'Đã được thay bằng file gửi sau' : 'Không có lượt chấm mới') : '…'}
          </Descriptions.Item>
          <Descriptions.Item label="Số dòng trong file">{detail?.rows ?? '…'}</Descriptions.Item>
          <Descriptions.Item label={marks ? 'Công đang dùng' : 'Lượt chấm đã nhận'}>
            {marks ? `${detail.staff} người, ${workText(marks)}, ${marks.off} ngày nghỉ` : detail ? `${detail.punches} (${detail.staff} nhân viên)` : '…'}
          </Descriptions.Item>
          <Descriptions.Item label="Dòng cần xử lý">
            {detail ? (
              errorsTotal === 0 ? (
                'Không có'
              ) : (
                <Space wrap size={4}>
                  <Tag color={detail.errors.open ? 'error' : 'default'}>Chưa xử lý: {detail.errors.open}</Tag>
                  <Tag>Đã sửa: {detail.errors.fixed}</Tag>
                  <Tag>Bỏ qua: {detail.errors.ignored}</Tag>
                  {detail.errors.open > 0 && <a onClick={() => go('errors', `file=${detail.id}`)}>Xem lại ›</a>}
                </Space>
              )
            ) : (
              '…'
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Theo chi nhánh">
            {detail
              ? detail.branches.length
                ? detail.branches.map((b) => (
                    <Tag key={b.code} title={b.name}>
                      {b.code}{marks ? '' : `: ${b.punches}`}
                    </Tag>
                  ))
                : '—'
              : '…'}
          </Descriptions.Item>
        </Descriptions>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <Typography.Title level={5} style={{ margin: 0 }}>
              Dữ liệu gốc từng dòng
            </Typography.Title>
            {!marks && (
              <Segmented
                size="small"
                value={only}
                onChange={(v) => {
                  setOnly(v as 'all' | 'errors');
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'Tất cả' },
                  { value: 'errors', label: `Chỉ dòng cần xử lý${detail ? ` (${errorsTotal})` : ''}` },
                ]}
              />
            )}
          </div>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
            {marks ? 'Đúng như trong file lúc nhập. d01 là ngày 1.' : 'Đúng như trong file lúc nhập (dòng đã sửa vẫn hiện giá trị cũ).'}
          </Typography.Paragraph>
          <Table<RawRow>
            size="small"
            rowKey="rowNo"
            loading={!rows}
            dataSource={rows?.rows}
            scroll={marks ? { x: 'max-content' } : undefined} // a month has 31 days side by side
            pagination={{
              current: page,
              pageSize: PAGE,
              total: rows?.total ?? 0,
              showSizeChanger: false,
              hideOnSinglePage: true,
              onChange: setPage,
              showTotal: (t) => `${t} dòng`,
            }}
            {...(marks ? { columns: [rowNo, ...values] } : phoneRows<RawRow>([rowNo, ...values, result]))}
          />
        </div>
      </Space>
    </Drawer>
  );
}
