// Nhập chấm công: the daily job of one person. Choose the file → look it over → done, then answer what the app did not understand.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Collapse, Form, Select, Space, Table, Tag, Typography, Upload } from 'antd';
import { Page, PageHead } from '../look/Look';
import { phoneRows } from '../look/phoneRows';
import { GhostRows } from '../look/Waiting';
import { CloudUploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { go } from '../App';
import { api, ApiError, FIELD_LABEL, type Field } from '../api';
import { guessMapping } from '../guessMapping';
import { showTime, showType } from '../plainText';
import { dailyTask, loadDays, type ReceivedDay } from '../sources/sources';
import { todoChanged } from '../todo';
import { previewMonth, type MonthPreview, type MonthResult } from '../upload/month';
import { PasteLink } from '../upload/PasteLink';
import { WaitingRows } from '../upload/WaitingRows';

const FileDetailDrawer = lazy(() => import('../upload/FileDetailDrawer').then((m) => ({ default: m.FileDetailDrawer })));
const MonthReview = lazy(() => import('../upload/MonthReview').then((m) => ({ default: m.MonthReview })));
const MonthDone = lazy(() => import('../upload/MonthReview').then((m) => ({ default: m.MonthDone })));

type UploadPreview = { kind?: 'punches'; headers: string[]; rows: string[][]; total: number };
type UploadResult = {
  fileId: number;
  rows: number;
  inserted: number;
  errors: number; // without duplicates
  duplicates: number; // punches we already had; nothing to do
  summary: { from: string; to: string } | { error: string } | null;
};
type FileRow = { id: number; kind?: 'attendance' | 'month_grid'; method?: 'file' | 'api'; filename: string; uploadedAt: string; punches: number; errorsOpen: number };
type Problem = { type: 'warning' | 'error'; text: string; fileId?: number };

const FIELDS: Field[] = ['staff_code', 'branch_code', 'punch_time', 'type'];
const REQUIRED: Field[] = ['staff_code', 'punch_time', 'type'];
const fmt = (d: string) => d.split('-').reverse().join('/');
const num = (n: number) => n.toLocaleString('vi-VN');
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

/** `#/upload?file=7` opens that file; `#/errors` and `#/errors?file=7` go to the rows waiting for an answer (links from other pages). */
function readLink(): { to: 'file' | 'rows'; file?: number } | null {
  const [path, query] = window.location.hash.replace(/^#\/?/, '').split('?');
  const id = Number(new URLSearchParams(query ?? '').get('file'));
  const file = Number.isInteger(id) && id > 0 ? id : undefined;
  if (path === 'errors') return { to: 'rows', file };
  return path === 'upload' && file ? { to: 'file', file } : null;
}

export function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<UploadPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | undefined>>({});
  const [ask, setAsk] = useState<Field[]>([]); // columns the app could not find by itself
  const [grid, setGrid] = useState<MonthPreview | null>(null); // the file is a bảng công tháng, not punches
  const [saved, setSaved] = useState<MonthResult | null>(null);
  const [savedSheets, setSavedSheets] = useState<string[]>([]); // of this file
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [files, setFiles] = useState<FileRow[] | null>(null); // null = not there yet
  const [days, setDays] = useState<ReceivedDay[] | null>(null);
  const [openFile, setOpenFile] = useState<number | null>(null);
  const [drawerUsed, setDrawerUsed] = useState(false);
  const [rowsOf, setRowsOf] = useState<number | undefined>(); // the questions of one file only
  const [jump, setJump] = useState(0);
  const [version, setVersion] = useState(0); // new file in: ask again what waits
  const lastPick = useRef(0);

  const showFile = (id: number | null) => {
    if (id !== null) setDrawerUsed(true);
    setOpenFile(id);
  };
  useEffect(() => {
    const follow = () => {
      const link = readLink();
      if (!link) return;
      if (link.to === 'file') showFile(link.file!);
      else {
        setOpenFile(null);
        setRowsOf(link.file);
        setJump((n) => n + 1);
      }
      history.replaceState(null, '', '#/upload'); // used once: a reload shows everything again
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  const load = useCallback(() => {
    api<FileRow[]>('/uploads')
      .then(setFiles)
      .catch((e: Error) => {
        setFiles((f) => f ?? []);
        setProblem({ type: 'error', text: `Không tải được danh sách file: ${e.message}` });
      });
    loadDays()
      .then(setDays)
      .catch(() => setDays(null)); // only the reminder line is missing then
  }, []);
  useEffect(load, [load]);

  function restart() {
    lastPick.current++;
    setFile(null);
    setPreview(null);
    setGrid(null);
    setSaved(null);
    setSavedSheets([]);
    setResult(null);
    setProblem(null);
    setReading(false);
    setRowsOf(undefined);
    setJump(0);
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
      const p = await api<UploadPreview | MonthPreview>('/uploads/preview', { method: 'POST', body: form });
      if (n !== lastPick.current) return; // another file was picked meanwhile
      if (p.kind === 'month') {
        setGrid(p);
        return;
      }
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

  /** The next bảng công of the same file, without choosing the file again. */
  async function nextSheet(sheet: string) {
    const n = ++lastPick.current;
    setProblem(null);
    try {
      const p = await previewMonth(file!, sheet);
      if (n !== lastPick.current) return;
      setSaved(null);
      setGrid(p);
    } catch (e) {
      if (n === lastPick.current) setProblem({ type: 'error', text: (e as Error).message });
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
      const done = await api<UploadResult>('/uploads', { method: 'POST', body: form });
      setResult(done);
      setRowsOf(done.errors > 0 ? done.fileId : undefined);
      setVersion((n) => n + 1);
      setJump(0); // stay at the result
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

  const step = result || saved ? 2 : preview || grid ? 1 : 0;
  const task = days && step === 0 ? dailyTask(days, vnToday()) : null;

  return (
    <Page>
      <PageHead title="Nhập chấm công" />
      {task && <Alert type={task.done ? 'success' : 'warning'} showIcon title={task.lines.map((l) => <div key={l}>{l}</div>)} />}

      <Card>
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
          <>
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
              <p className="ant-upload-hint">hoặc kéo file thả vào. File Excel (.xlsx) hoặc CSV lấy từ máy chấm công, hoặc bảng công tháng.</p>
            </Upload.Dragger>
            <PasteLink disabled={reading} onFile={(f) => void pick(f)} />
          </>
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

        <Suspense fallback={<GhostRows />}>
          {step === 1 && grid && file && (
            <MonthReview
              key={savedSheets.length}
              file={file}
              first={grid}
              onBack={restart}
              onSaved={(r, sheet) => {
                setSaved(r);
                setSavedSheets((l) => [...l, sheet]);
                setVersion((n) => n + 1);
                load();
                todoChanged();
              }}
            />
          )}
          {saved && <MonthDone result={saved} sheets={(grid?.sheets ?? []).filter((s) => !savedSheets.includes(s))} onSheet={(s) => void nextSheet(s)} onAgain={restart} onDetail={() => showFile(saved.fileId)} />}
        </Suspense>

        {step === 2 && result && <Done result={result} now={files?.find((f) => f.id === result.fileId)} onAgain={restart} onDetail={() => showFile(result.fileId)} />}
      </Card>

      {step !== 1 && <WaitingRows key={version} fileId={rowsOf} onAllFiles={() => setRowsOf(undefined)} jump={jump} onChanged={load} />}

      {step !== 1 && (
        <Card size="small" title="Các file đã nhập" extra={<Typography.Text type="secondary">bấm để xem</Typography.Text>}>
          <Table<FileRow>
            size="small"
            rowKey="id"
            loading={files === null}
            dataSource={files ?? []}
            locale={{ emptyText: 'Chưa nhập file nào' }}
            onRow={(f) => ({ onClick: () => showFile(f.id), style: { cursor: 'pointer' } })}
            pagination={{ defaultPageSize: 25, hideOnSinglePage: true, showSizeChanger: false }}
            {...phoneRows<FileRow>([
              { phone: 'left', title: 'Lúc nhập', dataIndex: 'uploadedAt', render: (v: string) => dayjs(v).format('HH:mm DD/MM/YYYY') },
              {
                phone: 'wide',
                title: 'File',
                dataIndex: 'filename',
                render: (v: string, f) => (
                  <>
                    <a>{v}</a>
                    {f.kind === 'month_grid' && <Tag style={{ marginInlineStart: 8 }}>Bảng công tháng</Tag>}
                    {f.method === 'api' && <Tag style={{ marginInlineStart: 8 }}>Máy tự gửi</Tag>}
                  </>
                ),
              },
              { phone: ['left', 'Lượt chấm đã nhận'], title: 'Lượt chấm đã nhận', dataIndex: 'punches', align: 'right', render: (n: number, f) => (f.kind === 'month_grid' ? '–' : num(n)) },
              {
                phone: ['right', 'Cần xử lý'],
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
                      <Tag color="warning" style={{ cursor: 'pointer', marginInlineEnd: 0 }}>{num(n)} ›</Tag>
                    </a>
                  ) : (
                    <Typography.Text type="success">✓ Không còn</Typography.Text>
                  ),
              },
            ])}
          />
        </Card>
      )}

      {drawerUsed && (
        <Suspense fallback={null}>
          <FileDetailDrawer fileId={openFile} onClose={() => setOpenFile(null)} />
        </Suspense>
      )}
    </Page>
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
  const [maybeWrong] = useState(() => !mapping.staff_code && !mapping.punch_time); // as it came in: not the moment someone clears a box
  const known = FIELDS.filter((f) => mapping[f]);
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
          {maybeWrong ? 'Có thể bạn chọn nhầm file' : missing.length ? 'File này có cột hệ thống chưa nhận ra' : `✓ Đã đọc được ${num(preview.total)} dòng`}
        </Typography.Text>
        <br />
        <Typography.Text type="secondary">{filename}</Typography.Text>
        {maybeWrong && <div>Trong file không thấy cột mã nhân viên và cột giờ chấm.</div>}
      </div>
      {maybeWrong && (
        <Button type={missing.length ? 'primary' : 'default'} size="large" disabled={busy} onClick={onBack}>
          Chọn file khác
        </Button>
      )}
      {ask.length > 0 && (
        <div>
          <Typography.Paragraph>{maybeWrong ? 'Nếu đúng là file chấm công, hãy chỉ giúp cột nào là:' : 'Trong file, cột nào là:'}</Typography.Paragraph>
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
          columns={known.length ? known.map((f) => ({ title: FIELD_LABEL[f], key: f, render: (_, r) => value(f, r) })) : preview.headers.map((h, i) => ({ title: h, key: `${i}`, render: (_, r) => r[i] }))}
        />
      </div>
      {ask.length === 0 && <Collapse ghost size="small" items={[{ key: 'columns', label: 'Thông tin bị nhầm cột? Chọn lại', children: picker(FIELDS) }]} />}
      <Space wrap>
        <Button type="primary" size="large" loading={busy} disabled={missing.length > 0} onClick={onSend}>
          Nhập vào hệ thống
        </Button>
        {!maybeWrong && (
          <Button size="large" disabled={busy} onClick={onBack}>
            Chọn file khác
          </Button>
        )}
      </Space>
    </Space>
  );
}

/** What happened, and the one thing to do next. */
function Done({ result, now, onAgain, onDetail }: { result: UploadResult; /** The same file in the list below: it changes with every answer. */ now?: FileRow; onAgain: () => void; onDetail: () => void }) {
  const { errors, duplicates, summary } = result;
  const left = now?.errorsOpen ?? errors;
  const inserted = now?.punches ?? result.inserted;
  // Answered, but no punch came of it.
  const skipped = errors - left - (inserted - result.inserted);
  const range = summary && 'to' in summary ? summary : null;
  const when = range ? (range.from === range.to ? ` ngày ${fmt(range.to)}` : ` từ ${fmt(range.from)} đến ${fmt(range.to)}`) : '';
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={4} style={{ margin: 0 }}>
          {inserted > 0 ? `✓ Đã nhận ${num(inserted)} lượt chấm${when}` : 'Không có lượt chấm mới'}
        </Typography.Title>
        <Typography.Text type="secondary">{left > 0 ? `Còn ${num(left)} dòng hệ thống chưa hiểu, bạn trả lời ở ngay bên dưới.` : errors > 0 ? `Các dòng còn lại đã trả lời hết${skipped > 0 ? `, trong đó ${num(skipped)} dòng bỏ qua, không lưu` : ''}. Bạn đã làm xong.` : 'Không có dòng nào cần xử lý. Bạn đã làm xong.'}</Typography.Text>
        {duplicates > 0 && (
          <div>
            <Typography.Text type="secondary">{num(duplicates)} dòng đã có từ trước nên được bỏ qua, không cần làm gì.</Typography.Text>
          </div>
        )}
      </div>
      {summary && 'error' in summary && (
        <Alert type="error" showIcon title="Đã lưu lượt chấm, nhưng số liệu chưa được cập nhật. Hãy báo kỹ thuật viên." description={summary.error} />
      )}
      <Space wrap>
        {range && (
          <Button type={left > 0 ? 'default' : 'primary'} size="large" onClick={() => go('attendance', `date=${range.to}`)}>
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
