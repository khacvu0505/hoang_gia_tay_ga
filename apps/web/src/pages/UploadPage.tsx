// Nhập chấm công: the daily job of one person. Choose the file → look it over → done. One step on screen at a time.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Collapse, Form, Select, Space, Steps, Table, Tag, Typography, Upload } from 'antd';
import { CloudUploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { go } from '../App';
import { api, ApiError, FIELD_LABEL, REASON_LABEL, type Field } from '../api';
import { guessMapping } from '../guessMapping';
import { showTime, showType } from '../plainText';
import { dailyTask, loadDays, type ReceivedDay } from '../sources/sources';
import { todoChanged } from '../todo';

const FileDetailDrawer = lazy(() => import('../upload/FileDetailDrawer').then((m) => ({ default: m.FileDetailDrawer })));

type UploadPreview = { headers: string[]; rows: string[][]; total: number };
type UploadResult = {
  fileId: number;
  rows: number;
  inserted: number;
  errors: number; // without duplicates
  duplicates: number; // punches we already had; nothing to do
  otherStore: number; // rows of other stores in a store's own file
  byReason: Record<string, number>;
  summary: { from: string; to: string } | { error: string } | null;
};
type FileRow = { id: number; method?: 'file' | 'api'; filename: string; uploadedAt: string; punches: number; errorsOpen: number };
type Problem = { type: 'warning' | 'error'; text: string; fileId?: number };

const FIELDS: Field[] = ['staff_code', 'branch_code', 'punch_time', 'type'];
const REQUIRED: Field[] = ['staff_code', 'punch_time', 'type'];
const fmt = (d: string) => d.split('-').reverse().join('/');
const num = (n: number) => n.toLocaleString('vi-VN');
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

/** `#/upload?file=7` opens that file's detail (links from other pages). */
function fileFromHash(): number | null {
  const id = Number(new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('file'));
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<UploadPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | undefined>>({});
  const [ask, setAsk] = useState<Field[]>([]); // columns the app could not find by itself
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [days, setDays] = useState<ReceivedDay[] | null>(null);
  const [openFile, setOpenFile] = useState<number | null>(null);
  const [drawerUsed, setDrawerUsed] = useState(false);
  const lastPick = useRef(0);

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

  const load = useCallback(() => {
    api<FileRow[]>('/uploads?kind=attendance')
      .then(setFiles)
      .catch((e: Error) => setProblem({ type: 'error', text: `Không tải được danh sách file: ${e.message}` }));
    loadDays()
      .then(setDays)
      .catch(() => setDays(null)); // only the reminder line is missing then
  }, []);
  useEffect(load, [load]);

  function restart() {
    lastPick.current++;
    setFile(null);
    setPreview(null);
    setResult(null);
    setProblem(null);
    setReading(false);
  }

  /** The API reads the file (nothing is saved), so what is shown always matches the real import. */
  async function pick(f: File) {
    restart();
    const n = lastPick.current;
    setFile(f);
    setReading(true);
    const form = new FormData();
    form.append('file', f);
    try {
      const p = await api<UploadPreview>('/uploads/preview', { method: 'POST', body: form });
      if (n !== lastPick.current) return; // another file was picked meanwhile
      if (p.total === 0) {
        setProblem({ type: 'error', text: 'File này không có lượt chấm nào. Hãy chọn file khác.' });
        return;
      }
      const guess = guessMapping(p.headers);
      setMapping(guess);
      setAsk(FIELDS.filter((x) => !guess[x]));
      setPreview(p);
    } catch (e) {
      if (n !== lastPick.current) return;
      const tooBig = e instanceof ApiError && e.status === 413;
      setProblem({ type: 'error', text: tooBig ? 'File lớn hơn 10 MB.' : (e as Error).message });
    } finally {
      if (n === lastPick.current) setReading(false);
    }
  }

  async function send() {
    if (!file) return;
    setBusy(true);
    setProblem(null);
    const form = new FormData();
    form.append('file', file);
    form.append('mapping', JSON.stringify(mapping));
    try {
      setResult(await api<UploadResult>('/uploads', { method: 'POST', body: form }));
      load();
      todoChanged();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setPreview(null);
        setProblem({ type: 'warning', text: 'File này đã được nhập rồi. Không có gì thay đổi.', fileId: e.body.fileId });
      } else {
        setProblem({ type: 'error', text: (e as Error).message });
      }
    } finally {
      setBusy(false);
    }
  }

  const step = result ? 2 : preview ? 1 : 0;
  const task = days && step === 0 ? dailyTask(days, vnToday()) : null;

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Nhập chấm công
      </Typography.Title>
      {task && <Alert type={task.done ? 'success' : 'warning'} showIcon title={task.lines.map((l) => <div key={l}>{l}</div>)} />}

      <Card>
        <Steps current={step} responsive={false} size="small" style={{ marginBottom: 24 }} items={[{ title: 'Chọn file' }, { title: 'Xem lại' }, { title: 'Xong' }]} />

        {problem && (
          <Alert
            type={problem.type}
            showIcon
            style={{ marginBottom: 16 }}
            title={problem.text}
            action={problem.fileId ? <Button size="small" onClick={() => showFile(problem.fileId ?? null)}>Xem file đó</Button> : undefined}
          />
        )}

        {step === 0 && (
          <Upload.Dragger
            accept=".xlsx,.csv,text/csv"
            disabled={reading}
            maxCount={1}
            showUploadList={false}
            beforeUpload={(f) => {
              void pick(f);
              return false; // keep the file here; it is sent on "Nhập vào hệ thống"
            }}
          >
            <p className="ant-upload-drag-icon">
              <CloudUploadOutlined />
            </p>
            <p className="ant-upload-text">{reading ? 'Đang đọc file…' : 'Bấm vào đây để chọn file chấm công'}</p>
            <p className="ant-upload-hint">hoặc kéo file thả vào. File Excel (.xlsx) hoặc CSV lấy từ máy chấm công.</p>
          </Upload.Dragger>
        )}

        {step === 1 && preview && file && (
          <Review
            filename={file.name}
            preview={preview}
            mapping={mapping}
            ask={ask}
            busy={busy}
            onMap={(f, v) => setMapping((m) => ({ ...m, [f]: v }))}
            onSend={() => void send()}
            onBack={restart}
          />
        )}

        {step === 2 && result && <Done result={result} onAgain={restart} onDetail={() => showFile(result.fileId)} />}
      </Card>

      <Card size="small" title="Các file đã nhập" extra={<Typography.Text type="secondary">bấm để xem</Typography.Text>}>
        <Table<FileRow>
          size="small"
          rowKey="id"
          dataSource={files}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: 'Chưa nhập file nào' }}
          onRow={(f) => ({ onClick: () => showFile(f.id), style: { cursor: 'pointer' } })}
          pagination={{ defaultPageSize: 5, hideOnSinglePage: true, showSizeChanger: false }}
          columns={[
            { title: 'Lúc nhập', dataIndex: 'uploadedAt', render: (v: string) => dayjs(v).format('HH:mm DD/MM/YYYY') },
            {
              title: 'File',
              dataIndex: 'filename',
              render: (v: string, f) => (
                <>
                  <a>{v}</a>
                  {f.method === 'api' && <Tag color="blue" style={{ marginInlineStart: 8 }}>Máy tự gửi</Tag>}
                </>
              ),
            },
            { title: 'Lượt chấm đã nhận', dataIndex: 'punches', align: 'right', render: num },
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
                    <Tag color="red" style={{ cursor: 'pointer', marginInlineEnd: 0 }}>{num(n)} ›</Tag>
                  </a>
                ) : (
                  <Typography.Text type="success">✓ Không còn</Typography.Text>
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

type ReviewProps = {
  filename: string;
  preview: UploadPreview;
  mapping: Record<string, string | undefined>;
  ask: Field[];
  busy: boolean;
  onMap: (f: Field, header: string | undefined) => void;
  onSend: () => void;
  onBack: () => void;
};

/** A few rows in plain words. Columns are only asked about when the app could not find them. */
function Review({ filename, preview, mapping, ask, busy, onMap, onSend, onBack }: ReviewProps) {
  const missing = REQUIRED.filter((f) => !mapping[f]);
  const picker = (fields: Field[]) => (
    <Form layout="vertical" style={{ maxWidth: 420 }}>
      {fields.map((f) => (
        <Form.Item key={f} label={FIELD_LABEL[f]} extra={f === 'branch_code' ? 'Không có thì để trống: tính theo chi nhánh của từng người.' : undefined} style={{ marginBottom: 12 }}>
          <Select
            allowClear
            placeholder="Chọn cột trong file"
            value={mapping[f]}
            onChange={(v?: string) => onMap(f, v)}
            options={preview.headers.map((h) => ({ value: h, label: h }))}
          />
        </Form.Item>
      ))}
    </Form>
  );
  const value = (f: Field, r: string[]) => {
    const raw = mapping[f] ? r[preview.headers.indexOf(mapping[f])] : '';
    return f === 'punch_time' ? showTime(raw) : f === 'type' ? showType(raw) : raw;
  };

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Typography.Text strong style={{ fontSize: 16 }}>
          {missing.length ? 'File này có cột hệ thống chưa nhận ra' : `✓ Đã đọc được ${num(preview.total)} dòng`}
        </Typography.Text>
        <br />
        <Typography.Text type="secondary">{filename}</Typography.Text>
      </div>
      {ask.length > 0 && (
        <div>
          <Typography.Paragraph>Trong file, cột nào là:</Typography.Paragraph>
          {picker(ask)}
        </div>
      )}
      <div>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
          {preview.total > preview.rows.length ? `${preview.rows.length} dòng đầu trong file:` : 'Các dòng trong file:'}
        </Typography.Paragraph>
        <Table<string[]>
          size="small"
          pagination={false}
          rowKey={(r) => preview.rows.indexOf(r)}
          dataSource={preview.rows}
          scroll={{ x: 'max-content' }}
          columns={FIELDS.filter((f) => mapping[f]).map((f) => ({ title: FIELD_LABEL[f], key: f, render: (_, r) => value(f, r) }))}
        />
      </div>
      {ask.length === 0 && <Collapse ghost size="small" items={[{ key: 'columns', label: 'Thông tin bị nhầm cột? Chọn lại', children: picker(FIELDS) }]} />}
      <Space wrap>
        <Button type="primary" size="large" loading={busy} disabled={missing.length > 0} onClick={onSend}>
          Nhập vào hệ thống
        </Button>
        <Button size="large" disabled={busy} onClick={onBack}>
          Chọn file khác
        </Button>
      </Space>
    </Space>
  );
}

/** What happened, and the one thing to do next. */
function Done({ result, onAgain, onDetail }: { result: UploadResult; onAgain: () => void; onDetail: () => void }) {
  const { inserted, errors, duplicates, otherStore, byReason, summary } = result;
  const range = summary && 'to' in summary ? summary : null;
  const when = range ? (range.from === range.to ? ` ngày ${fmt(range.to)}` : ` từ ${fmt(range.from)} đến ${fmt(range.to)}`) : '';
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={4} style={{ margin: 0 }}>
          {inserted > 0 ? `✓ Đã nhận ${num(inserted)} lượt chấm${when}` : 'Không có lượt chấm mới'}
        </Typography.Title>
        <Typography.Text type="secondary">{errors === 0 ? 'Không có dòng nào cần xử lý. Bạn đã làm xong.' : `Còn ${num(errors)} dòng hệ thống chưa hiểu, cần bạn xem lại:`}</Typography.Text>
        {otherStore > 0 && (
          <div>
            <Typography.Text type="secondary">{num(otherStore)} dòng của cửa hàng khác nên không nhận.</Typography.Text>
          </div>
        )}
        {duplicates > 0 && (
          <div>
            <Typography.Text type="secondary">{num(duplicates)} dòng đã có từ trước nên được bỏ qua, không cần làm gì.</Typography.Text>
          </div>
        )}
        {errors > 0 && (
          <div style={{ marginTop: 8 }}>
            {Object.entries(byReason).map(([r, n]) => (
              <Tag key={r}>
                {REASON_LABEL[r] ?? r}: {num(n)}
              </Tag>
            ))}
          </div>
        )}
      </div>
      {summary && 'error' in summary && (
        <Alert type="error" showIcon title="Đã lưu lượt chấm, nhưng số liệu chưa được cập nhật. Hãy báo kỹ thuật viên." description={summary.error} />
      )}
      <Space wrap>
        {errors > 0 && (
          <Button type="primary" size="large" onClick={() => go('errors', `file=${result.fileId}`)}>
            Xem lại {num(errors)} dòng ›
          </Button>
        )}
        {range && (
          <Button type={errors > 0 ? 'default' : 'primary'} size="large" onClick={() => go('attendance', `date=${range.to}`)}>
            Xem chấm công ngày {fmt(range.to)} ›
          </Button>
        )}
        <Button size="large" onClick={onAgain}>
          Nhập file khác
        </Button>
        <Button type="link" onClick={onDetail}>
          Chi tiết file
        </Button>
      </Space>
    </Space>
  );
}
