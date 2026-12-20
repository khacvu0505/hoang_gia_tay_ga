import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Descriptions, Form, Select, Space, Table, Tabs, Tag, Typography, Upload } from 'antd';
import { FileTextOutlined, ShopOutlined, TeamOutlined } from '@ant-design/icons';
import { go } from '../App';
import { api, ApiError, FIELD_LABEL, REASON_LABEL, type Field } from '../api';
import { guessMapping, peekCsv } from '../csvPeek';

const FileDetailDrawer = lazy(() => import('../upload/FileDetailDrawer').then((m) => ({ default: m.FileDetailDrawer })));

type UploadResult = {
  fileId: number;
  rows: number;
  inserted: number;
  errors: number;
  byReason: Record<string, number>;
  summary: { from: string; to: string; staffDays: number; branchDays: number } | { error: string } | null;
};
type FileRow = {
  id: number;
  kind: string;
  filename: string;
  uploadedAt: string;
  rows: number;
  punches: number;
  errorsOpen: number;
  errorsTotal: number;
};

const FIELDS: Field[] = ['staff_code', 'branch_code', 'punch_time', 'type'];
const REQUIRED: Field[] = ['staff_code', 'punch_time', 'type'];

/** `#/upload?file=7` opens that file's detail (links from other pages). */
function fileFromHash(): number | null {
  const id = Number(new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('file'));
  return Number.isInteger(id) && id > 0 ? id : null;
}

const soonTab = (key: string, icon: ReactNode, label: string) => ({
  key,
  disabled: true,
  label: (
    <span>
      {icon} {label} <Tag style={{ marginInlineStart: 4, fontSize: 12, lineHeight: '16px' }}>Sắp có</Tag>
    </span>
  ),
});

/** One tab per data source. Only attendance exists today; the others show what is coming. */
export function UploadPage() {
  return (
    <Space orientation="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Tải file lên
      </Typography.Title>
      <Tabs
        defaultActiveKey="attendance"
        items={[
          {
            key: 'attendance',
            label: (
              <span>
                <TeamOutlined /> Chấm công
              </span>
            ),
            children: <AttendanceUpload />,
          },
          soonTab('sales', <ShopOutlined />, 'Bán hàng (KiotViet)'),
          soonTab('branch-reports', <FileTextOutlined />, 'Báo cáo chi nhánh'),
        ]}
      />
    </Space>
  );
}

function AttendanceUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [preview, setPreview] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [problem, setProblem] = useState<{ type: 'warning' | 'error'; text: string } | null>(null);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [openFile, setOpenFile] = useState<number | null>(null);
  const [drawerUsed, setDrawerUsed] = useState(false);
  const showFile = (id: number | null) => {
    if (id !== null) setDrawerUsed(true);
    setOpenFile(id);
  };

  useEffect(() => {
    const id = fileFromHash();
    if (id === null) return;
    showFile(id);
    history.replaceState(null, '', '#/upload');
  }, []);

  const loadFiles = useCallback(() => {
    api<FileRow[]>('/uploads?kind=attendance')
      .then(setFiles)
      .catch((e: Error) => setProblem({ type: 'error', text: `Không tải được danh sách file: ${e.message}` }));
  }, []);
  useEffect(loadFiles, [loadFiles]);

  async function pick(f: File) {
    setFile(f);
    setResult(null);
    setProblem(null);
    const peek = await peekCsv(f);
    setHeaders(peek.headers);
    setPreview(peek.rows);
    setMapping(guessMapping(peek.headers));
  }

  const missing = REQUIRED.filter((f) => !mapping[f]);

  async function send() {
    if (!file) return;
    setBusy(true);
    setProblem(null);
    setResult(null);
    const form = new FormData();
    form.append('file', file);
    form.append('mapping', JSON.stringify(mapping));
    try {
      setResult(await api<UploadResult>('/uploads', { method: 'POST', body: form }));
      loadFiles();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setProblem({ type: 'warning', text: `File này đã được tải lên rồi (file #${e.body.fileId}). Không có gì thay đổi.` });
      } else {
        setProblem({ type: 'error', text: (e as Error).message });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Space orientation="vertical" size="large" style={{ width: '100%' }}>
      <Card title="1. Chọn file CSV">
        <Upload.Dragger
          accept=".csv,text/csv"
          maxCount={1}
          showUploadList={false}
          beforeUpload={(f) => {
            void pick(f);
            return false; // keep the file here; it is sent on "Tải lên"
          }}
        >
          <p>Kéo file vào đây hoặc bấm để chọn</p>
          <p className="ant-upload-hint">{file ? `Đã chọn: ${file.name}` : 'CSV, tối đa 10 MB'}</p>
        </Upload.Dragger>
      </Card>

      {file && (
        <Card title="2. Ghép cột">
          <Typography.Paragraph type="secondary">
            Chọn cột trong file tương ứng với từng thông tin. Mã chi nhánh có thể bỏ trống (dùng chi nhánh của nhân viên).
          </Typography.Paragraph>
          <Form layout="vertical" style={{ maxWidth: 640 }}>
            {FIELDS.map((f) => (
              <Form.Item key={f} label={FIELD_LABEL[f]} required={REQUIRED.includes(f)} style={{ marginBottom: 12 }}>
                <Select
                  allowClear
                  placeholder="Chọn cột"
                  value={mapping[f]}
                  onChange={(v) => setMapping((m) => ({ ...m, [f]: v }))}
                  options={headers.map((h) => ({ value: h, label: h }))}
                />
              </Form.Item>
            ))}
          </Form>
          {preview.length > 0 && (
            <Table
              size="small"
              pagination={false}
              rowKey={(_, i) => String(i)}
              dataSource={preview}
              columns={headers.map((h, i) => ({ title: h, key: h, render: (_: unknown, r: string[]) => r[i] }))}
              scroll={{ x: true }}
            />
          )}
          <Button type="primary" style={{ marginTop: 16 }} loading={busy} disabled={missing.length > 0} onClick={send}>
            Tải lên
          </Button>
          {missing.length > 0 && (
            <Typography.Text type="secondary" style={{ marginLeft: 12 }}>
              Còn thiếu: {missing.map((m) => FIELD_LABEL[m]).join(', ')}
            </Typography.Text>
          )}
        </Card>
      )}

      {problem && <Alert type={problem.type} showIcon title={problem.text} />}

      {result && (
        <Card title="Kết quả">
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="File">
              <a onClick={() => showFile(result.fileId)}>#{result.fileId} · xem chi tiết</a>
            </Descriptions.Item>
            <Descriptions.Item label="Số dòng trong file">{result.rows}</Descriptions.Item>
            <Descriptions.Item label="Lượt chấm đã nhận">{result.inserted}</Descriptions.Item>
            <Descriptions.Item label="Dòng lỗi">
              {result.errors === 0
                ? 'Không có'
                : Object.entries(result.byReason).map(([r, n]) => (
                    <Tag key={r} color="red">
                      {REASON_LABEL[r] ?? r}: {n}
                    </Tag>
                  ))}
              {result.errors > 0 && (
                <Button type="link" onClick={() => go('errors', `file=${result.fileId}`)}>
                  Xem và sửa dòng lỗi
                </Button>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Tổng hợp">
              {result.summary === null
                ? 'Không có lượt chấm mới'
                : 'error' in result.summary
                  ? <Typography.Text type="danger">Chưa tính lại được: {result.summary.error}</Typography.Text>
                  : `Đã tính lại ${result.summary.from} → ${result.summary.to}`}
            </Descriptions.Item>
          </Descriptions>
        </Card>
      )}

      <Card title="Các file chấm công đã tải lên" extra={<Typography.Text type="secondary">bấm một dòng để xem chi tiết</Typography.Text>}>
        <Table
          size="small"
          rowKey="id"
          dataSource={files}
          scroll={{ x: 'max-content' }}
          onRow={(f) => ({ onClick: () => showFile(f.id), style: { cursor: 'pointer' } })}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          columns={[
            { title: '#', dataIndex: 'id', width: 60 },
            { title: 'Tên file', dataIndex: 'filename', render: (v: string) => <a>{v}</a> },
            { title: 'Lúc tải', dataIndex: 'uploadedAt', render: (v: string) => new Date(v).toLocaleString('vi-VN') },
            { title: 'Số dòng', dataIndex: 'rows', align: 'right' },
            { title: 'Lượt chấm', dataIndex: 'punches', align: 'right' },
            {
              title: 'Lỗi chưa xử lý',
              key: 'err',
              align: 'right',
              render: (_: unknown, f: FileRow) =>
                f.errorsOpen ? (
                  <a
                    onClick={(e) => {
                      e.stopPropagation();
                      go('errors', `file=${f.id}`);
                    }}
                    title="Xem các dòng lỗi của file này"
                  >
                    <Tag color="red" style={{ cursor: 'pointer', marginInlineEnd: 0 }}>
                      {f.errorsOpen} ›
                    </Tag>
                  </a>
                ) : (
                  `0 / ${f.errorsTotal}`
                ),
            },
          ]}
        />
      </Card>

      {drawerUsed && (
        <Suspense fallback={null}>
          <FileDetailDrawer fileId={openFile} onClose={() => setOpenFile(null)} />
        </Suspense>
      )}
    </Space>
  );
}
