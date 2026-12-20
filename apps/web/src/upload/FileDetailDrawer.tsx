// One uploaded file: what it added, which days and branches it covers, and its rows exactly as uploaded, each with
// what happened to it (imported, or an error row and how that error was handled). Read-only.
import { useEffect, useState } from 'react';
import { Alert, Descriptions, Drawer, Grid, Segmented, Space, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { go } from '../App';
import { api, REASON_LABEL } from '../api';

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
};
type RawRow = { rowNo: number; payload: Record<string, string>; status: 'imported' | 'open' | 'fixed' | 'ignored'; reason: string | null };

const PAGE = 50;
const fmt = (d: string) => dayjs(d).format('DD/MM/YYYY');
const STATUS: Record<RawRow['status'], { color: string; text: string }> = {
  imported: { color: 'success', text: '✓ Đã nhận' },
  open: { color: 'error', text: 'Lỗi' },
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
  const errorsTotal = detail ? detail.errors.open + detail.errors.fixed + detail.errors.ignored : 0;

  return (
    <Drawer
      open={fileId !== null}
      onClose={onClose}
      size={wide ? 760 : '100%'}
      destroyOnHidden
      title={detail ? `File #${detail.id} · ${detail.filename}` : `File #${fileId ?? ''}`}
    >
      {err && <Alert type="error" showIcon title={`Không tải được: ${err}`} style={{ marginBottom: 16 }} />}
      <Space orientation="vertical" size={20} style={{ width: '100%' }}>
        <Descriptions size="small" bordered column={1} styles={{ label: { width: 170 } }}>
          <Descriptions.Item label="Loại dữ liệu">Chấm công</Descriptions.Item>
          <Descriptions.Item label="Lúc tải">{detail ? dayjs(detail.uploadedAt).format('HH:mm DD/MM/YYYY') : '…'}</Descriptions.Item>
          <Descriptions.Item label="Số ngày có dữ liệu">
            {detail ? (detail.days ? `${fmt(detail.days.from)} → ${fmt(detail.days.to)}` : 'Không có lượt chấm mới') : '…'}
          </Descriptions.Item>
          <Descriptions.Item label="Số dòng trong file">{detail?.rows ?? '…'}</Descriptions.Item>
          <Descriptions.Item label="Lượt chấm đã nhận">
            {detail ? `${detail.punches} (${detail.staff} nhân viên)` : '…'}
          </Descriptions.Item>
          <Descriptions.Item label="Dòng lỗi">
            {detail ? (
              errorsTotal === 0 ? (
                'Không có'
              ) : (
                <Space wrap size={4}>
                  <Tag color={detail.errors.open ? 'error' : 'default'}>Chưa xử lý: {detail.errors.open}</Tag>
                  <Tag>Đã sửa: {detail.errors.fixed}</Tag>
                  <Tag>Bỏ qua: {detail.errors.ignored}</Tag>
                  {detail.errors.open > 0 && <a onClick={() => go('errors', `file=${detail.id}`)}>Xem và sửa ›</a>}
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
                      {b.code}: {b.punches}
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
            <Segmented
              size="small"
              value={only}
              onChange={(v) => {
                setOnly(v as 'all' | 'errors');
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'Tất cả' },
                { value: 'errors', label: `Chỉ dòng lỗi${detail ? ` (${errorsTotal})` : ''}` },
              ]}
            />
          </div>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
            Đúng như trong file lúc tải lên (dòng đã sửa vẫn hiện giá trị cũ).
          </Typography.Paragraph>
          <Table<RawRow>
            size="small"
            rowKey="rowNo"
            loading={!rows}
            dataSource={rows?.rows}
            scroll={{ x: 'max-content' }}
            pagination={{
              current: page,
              pageSize: PAGE,
              total: rows?.total ?? 0,
              showSizeChanger: false,
              hideOnSinglePage: true,
              onChange: setPage,
              showTotal: (t) => `${t} dòng`,
            }}
            columns={[
              { title: 'Dòng', dataIndex: 'rowNo', width: 64, align: 'right' },
              ...columns.map((c) => ({ title: c, key: c, render: (_: unknown, r: RawRow) => r.payload[c] ?? '' })),
              {
                title: 'Kết quả',
                key: 'status',
                render: (_: unknown, r: RawRow) => (
                  <Tag color={STATUS[r.status].color} style={{ marginInlineEnd: 0 }}>
                    {STATUS[r.status].text}
                    {r.reason ? `: ${REASON_LABEL[r.reason] ?? r.reason}` : ''}
                  </Tag>
                ),
              },
            ]}
          />
        </div>
      </Space>
    </Drawer>
  );
}
