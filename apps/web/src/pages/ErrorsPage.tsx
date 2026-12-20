import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { App, Button, Form, Input, Modal, Segmented, Select, Space, Table, Tabs, Tag, Typography } from 'antd';
import { FileTextOutlined, ShopOutlined, TeamOutlined } from '@ant-design/icons';
import { api, ApiError, FIELD_LABEL, REASON_LABEL, type Field } from '../api';

type ErrorRow = {
  id: number;
  fileId: number;
  filename: string;
  rowNo: number;
  reason: string;
  reasonText: string;
  payload: Record<string, string>;
  status: 'open' | 'fixed' | 'ignored';
};
/** Sources of data. Only attendance has files today; the others show what is coming (same as Tải file lên). */
type Kind = 'attendance';

const soonTab = (key: string, icon: ReactNode, label: string) => ({
  key,
  disabled: true,
  label: (
    <span>
      {icon} {label} <Tag style={{ marginInlineStart: 4, fontSize: 12, lineHeight: '16px' }}>Sắp có</Tag>
    </span>
  ),
});

type FixResult = { summary: { from: string } | { error: string } };

const STATUS_LABEL = { open: 'Chưa xử lý', ignored: 'Bỏ qua', fixed: 'Đã sửa' } as const;
const STATUS_COLOR = { open: 'red', ignored: 'default', fixed: 'green' } as const;
const FIELDS: Field[] = ['staff_code', 'branch_code', 'punch_time', 'type'];
// Short column titles (the fix form keeps the longer FIELD_LABEL with the format hint).
const COLUMN_TITLE: Record<Field, string> = { staff_code: 'Mã NV', branch_code: 'Chi nhánh', punch_time: 'Giờ chấm', type: 'Loại' };

/** #/errors?file=2 (from Tải file lên) preselects that file. */
const fileFromHash = () => {
  const v = Number(new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('file'));
  return Number.isInteger(v) && v > 0 ? v : undefined;
};

export function ErrorsPage() {
  const { message, modal } = App.useApp();
  const [status, setStatus] = useState<'open' | 'ignored' | 'fixed' | 'all'>('open');
  const [fileId, setFileId] = useState<number | undefined>(fileFromHash);
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [rows, setRows] = useState<ErrorRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<ErrorRow | null>(null);
  const [kind, setKind] = useState<Kind>('attendance');
  const [counts, setCounts] = useState<Partial<Record<Kind, number>>>({});

  const load = useCallback(() => {
    setLoading(true);
    const q = new URLSearchParams();
    q.set('kind', kind);
    if (status !== 'all') q.set('status', status);
    api<ErrorRow[]>(`/errors?${q}`)
      .then(setRows)
      .catch((e: Error) => message.error(`Không tải được: ${e.message}`))
      .finally(() => setLoading(false));
    api<Partial<Record<Kind, number>>>('/errors/counts')
      .then(setCounts)
      .catch(() => setCounts({})); // the tab just shows no number
  }, [kind, status, message]);
  useEffect(load, [load]);
  useEffect(() => {
    // The ?file= link is read once (above); drop it so clearing the filter and reloading shows every file.
    if (window.location.hash.includes('?')) history.replaceState(null, '', '#/errors');
  }, []);

  const files = [...new Map(rows.map((r) => [r.fileId, r.filename])).entries()];
  const shown = fileId ? rows.filter((r) => r.fileId === fileId) : rows;
  const duplicates = shown.filter((r) => r.status === 'open' && r.reason === 'duplicate');
  useEffect(() => setSelected([]), [status, fileId, rows]); // a selection never outlives what it was made on

  // Ignore many rows: one PATCH each (the API has no bulk call); stops at the first failure and says how far it got.
  function ignoreMany(ids: number[], what: string) {
    modal.confirm({
      title: `Bỏ qua ${ids.length} dòng?`,
      content: `${what}. Các dòng này chuyển sang tab "Bỏ qua" và có thể mở lại sau.`,
      okText: 'Bỏ qua',
      cancelText: 'Huỷ',
      onOk: async () => {
        setBulkBusy(true);
        let done = 0;
        try {
          for (const id of ids) {
            await api(`/errors/${id}`, { method: 'PATCH', json: { status: 'ignored' } });
            done++;
          }
          message.success(`Đã bỏ qua ${done} dòng`);
        } catch (e) {
          message.error(`Đã bỏ qua ${done}/${ids.length} dòng, sau đó lỗi: ${(e as Error).message}`);
        } finally {
          setBulkBusy(false);
          load();
        }
      },
    });
  }

  async function changeStatus(r: ErrorRow, to: 'ignored' | 'open') {
    try {
      await api(`/errors/${r.id}`, { method: 'PATCH', json: { status: to } });
      message.success(to === 'ignored' ? 'Đã bỏ qua dòng này' : 'Đã mở lại');
      load();
    } catch (e) {
      message.error((e as Error).message);
    }
  }

  const openFix = (r: ErrorRow) => setEditing(r);

  return (
    <Space orientation="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Lỗi dữ liệu
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
        Các dòng không đưa được vào hệ thống. Sửa để nhận lượt chấm, hoặc bỏ qua nếu dòng đó không cần.
      </Typography.Paragraph>

      <Tabs
        activeKey={kind}
        onChange={(k) => {
          setKind(k as Kind);
          setFileId(undefined);
        }}
        style={{ marginBottom: -16 }}
        items={[
          {
            key: 'attendance',
            label: (
              <span>
                <TeamOutlined /> Chấm công{counts.attendance !== undefined ? ` (${counts.attendance})` : ''}
              </span>
            ),
          },
          soonTab('sales', <ShopOutlined />, 'Bán hàng (KiotViet)'),
          soonTab('branch-reports', <FileTextOutlined />, 'Báo cáo chi nhánh'),
        ]}
      />

      <Space wrap>
        <Segmented
          value={status}
          onChange={(v) => setStatus(v as typeof status)}
          options={[
            { value: 'open', label: STATUS_LABEL.open },
            { value: 'ignored', label: STATUS_LABEL.ignored },
            { value: 'fixed', label: STATUS_LABEL.fixed },
            { value: 'all', label: 'Tất cả' },
          ]}
        />
        <Select
          allowClear
          placeholder="Tất cả file"
          style={{ minWidth: 280 }}
          value={fileId}
          onChange={setFileId}
          options={files.map(([id, name]) => ({ value: id, label: `#${id} ${name}` }))}
        />
        <Typography.Text type="secondary">{shown.length} dòng</Typography.Text>
      </Space>

      {status === 'open' && (selected.length > 0 || duplicates.length > 0) && (
        <Space wrap>
          {selected.length > 0 && (
            <Button loading={bulkBusy} onClick={() => ignoreMany(selected, `${selected.length} dòng đã chọn`)}>
              Bỏ qua {selected.length} dòng đã chọn
            </Button>
          )}
          {duplicates.length > 0 && (
            <Button
              loading={bulkBusy}
              onClick={() =>
                ignoreMany(
                  duplicates.map((r) => r.id),
                  'Các dòng "Trùng" là lượt chấm đã có trong hệ thống, sửa cũng không thêm được gì',
                )
              }
            >
              Bỏ qua tất cả dòng Trùng ({duplicates.length})
            </Button>
          )}
        </Space>
      )}

      <Table
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={shown}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        scroll={{ x: 'max-content' }}
        rowSelection={
          status === 'open'
            ? { selectedRowKeys: selected, onChange: (keys) => setSelected(keys as number[]), columnWidth: 40 }
            : undefined
        }
        columns={[
          { title: 'File', dataIndex: 'fileId', width: 60, render: (v: number) => `#${v}`, responsive: ['md'] },
          { title: 'Dòng', dataIndex: 'rowNo', width: 70, align: 'right' },
          {
            title: 'Lỗi',
            key: 'reason',
            render: (_: unknown, r: ErrorRow) => (
              <span title={r.reasonText}>
                <Tag color="red">{REASON_LABEL[r.reason] ?? r.reason}</Tag>
              </span>
            ),
          },
          ...FIELDS.map((f) => ({
            title: COLUMN_TITLE[f],
            key: f,
            render: (_: unknown, r: ErrorRow) =>
              r.payload[f] ? <code>{r.payload[f]}</code> : <Typography.Text type="danger">(trống)</Typography.Text>,
          })),
          // Only on "Tất cả": on the other tabs every row has the same status.
          ...(status === 'all'
            ? [
                {
                  title: 'Trạng thái',
                  dataIndex: 'status',
                  render: (s: ErrorRow['status']) => <Tag color={STATUS_COLOR[s]}>{STATUS_LABEL[s]}</Tag>,
                },
              ]
            : []),
          {
            title: '',
            key: 'act',
            fixed: 'right' as const,
            render: (_: unknown, r: ErrorRow) =>
              r.status === 'fixed' ? null : (
                <Space size={0}>
                  <Button type="link" size="small" onClick={() => openFix(r)}>
                    Sửa
                  </Button>
                  <Button type="link" size="small" onClick={() => changeStatus(r, r.status === 'open' ? 'ignored' : 'open')}>
                    {r.status === 'open' ? 'Bỏ qua' : 'Mở lại'}
                  </Button>
                </Space>
              ),
          },
        ]}
      />

      {editing && (
        <FixModal
          key={editing.id}
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </Space>
  );
}

/**
 * The fix popup. It is mounted once per row (key = row id) and owns its form, so a new row always starts from
 * its own values: a form shared across rows kept the previous row's values, because initialValues never
 * overwrite values already in the form.
 */
function FixModal({ row, onClose, onSaved }: { row: ErrorRow; onClose: () => void; onSaved: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Record<Field, string>>();
  const [saving, setSaving] = useState(false);

  async function save() {
    const values = await form.validateFields();
    setSaving(true);
    try {
      const res = await api<FixResult>(`/errors/${row.id}/fix`, { method: 'POST', json: values });
      message.success(
        'error' in res.summary ? `Đã lưu, nhưng chưa tính lại được: ${res.summary.error}` : `Đã lưu và tính lại ngày ${res.summary.from}`,
      );
      onSaved();
    } catch (e) {
      const reason = e instanceof ApiError ? e.body.reason : undefined;
      message.error(reason ? `Vẫn còn lỗi: ${REASON_LABEL[reason] ?? reason}` : (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      title={`Sửa dòng ${row.rowNo} (file #${row.fileId})`}
      onCancel={onClose}
      onOk={save}
      okText="Lưu"
      cancelText="Huỷ"
      confirmLoading={saving}
    >
      <Typography.Paragraph type="secondary">Lỗi: {row.reasonText}</Typography.Paragraph>
      <Form form={form} layout="vertical" initialValues={Object.fromEntries(FIELDS.map((f) => [f, row.payload[f] ?? '']))}>
        {FIELDS.map((f) => (
          <Form.Item
            key={f}
            name={f}
            label={FIELD_LABEL[f]}
            rules={f === 'branch_code' ? [] : [{ required: true, whitespace: true, message: 'Không được để trống' }]}
          >
            <Input placeholder={f === 'punch_time' ? '2026-12-07 07:25:00' : undefined} />
          </Form.Item>
        ))}
      </Form>
    </Modal>
  );
}
