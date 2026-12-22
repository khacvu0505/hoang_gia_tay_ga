// Cần xử lý: what the app could not work out by itself, asked as questions. One answer settles every row behind it.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, App, Button, Card, Popconfirm, Segmented, Space, Table, Tag, Typography } from 'antd';
import { api, REASON_LABEL, type Field } from '../api';
import { useMe } from '../auth/auth';
import { BranchModal } from '../catalog/BranchModal';
import { loadBranches, loadStaff, rebuildError, retryText, type Branch, type Staff } from '../catalog/catalog';
import { StaffModal } from '../catalog/StaffModal';
import { showTime, showType } from '../plainText';
import { todoChanged } from '../todo';
import { FixRowModal, type ErrorRow } from '../upload/FixRowModal';
import { LinkCodeModal } from '../upload/LinkCodeModal';
import { aboutCode, answerWord, forgetWord, ignoreRows, loadQuestions, type Questions, type WaitingCode, type WaitingWord } from '../upload/questions';

type View = 'open' | 'ignored' | 'fixed';
type Dialog = { kind: 'link' | 'new'; code: WaitingCode } | { kind: 'fix'; row: ErrorRow } | null;

const FIELDS: Field[] = ['staff_code', 'branch_code', 'punch_time', 'type'];
const COLUMN_TITLE: Record<Field, string> = { staff_code: 'Mã NV', branch_code: 'Chi nhánh', punch_time: 'Giờ chấm', type: 'Vào / Ra' };
const TYPE_LABEL = { in: 'Vào', out: 'Ra' } as const;
const FIRST_CODES = 5; // a long list looks like endless work; the rest is one click away
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

/** #/errors?file=2 (from Nhập chấm công) shows only that file. */
const fileFromHash = () => {
  const v = Number(new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('file'));
  return Number.isInteger(v) && v > 0 ? v : undefined;
};

export function ErrorsPage() {
  const owner = useMe().role === 'owner';
  const { message, modal } = App.useApp();
  const [view, setView] = useState<View>('open');
  const [fileId, setFileId] = useState<number | undefined>(fileFromHash);
  const [questions, setQuestions] = useState<Questions | null>(null);
  const [rows, setRows] = useState<ErrorRow[]>([]);
  const [people, setPeople] = useState<{ staff: Staff[]; branches: Branch[] }>({ staff: [], branches: [] });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [allCodes, setAllCodes] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const q = new URLSearchParams({ kind: 'attendance', status: view });
    if (fileId) q.set('fileId', String(fileId));
    if (view === 'open') q.set('single', '1');
    try {
      const [r, qs, staff, branches] = await Promise.all([api<ErrorRow[]>(`/errors?${q}`), loadQuestions(fileId), loadStaff(), loadBranches()]);
      setRows(r);
      setQuestions(qs);
      setPeople({ staff, branches });
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
    todoChanged();
  }, [view, fileId]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    // The ?file= link is read once (above); drop it so a reload shows everything again.
    if (window.location.hash.includes('?')) history.replaceState(null, '', '#/errors');
  }, []);

  /** Runs one answer, says what it did, and shows what is left. */
  async function run(work: () => Promise<string>) {
    try {
      message.success(await work(), 5);
    } catch (e) {
      message.error((e as Error).message, 6);
    }
    await load();
  }
  const explain = (w: WaitingWord, type: 'in' | 'out') =>
    run(async () => {
      const { retry } = await answerWord(w.word, type);
      const failed = rebuildError(retry.summary);
      return [`Đã nhớ: ${w.word} là ${TYPE_LABEL[type]}.`, retryText(retry), failed && `Số liệu chưa được cập nhật: ${failed}`].filter(Boolean).join(' ');
    });
  function confirmIgnore(what: Parameters<typeof ignoreRows>[0], n: number) {
    modal.confirm({
      title: `Bỏ qua ${n} dòng?`,
      content: 'Các dòng này sẽ không được tính công. Bạn có thể mở lại trong mục "Đã bỏ qua".',
      okText: 'Bỏ qua',
      cancelText: 'Huỷ',
      onOk: () => run(async () => `Đã bỏ qua ${(await ignoreRows(what)).ignored} dòng.`),
    });
  }
  const setStatus = (r: ErrorRow, status: 'ignored' | 'open') =>
    run(async () => {
      await api(`/errors/${r.id}`, { method: 'PATCH', json: { status } });
      return status === 'ignored' ? 'Đã bỏ qua dòng này.' : 'Đã mở lại.';
    });

  const codes = questions?.codes ?? [];
  const words = questions?.words ?? [];
  const known = questions?.known ?? [];
  const waiting = [...codes, ...words].reduce((n, x) => n + x.rows, 0) + rows.length;
  const closeAndLoad = () => {
    setDialog(null);
    void load();
  };

  /** A new person starts with what the rows already say; the branch only when all of them agree. */
  function newPerson(c: WaitingCode) {
    const only = c.branchCodes.length === 1 ? c.branchCodes[0] : undefined;
    const branch = people.branches.find((b) => b.code === only || b.aliases.some((a) => a.code === only));
    return { staff: null, code: c.code, branchId: (branch ?? (people.branches.length === 1 ? people.branches[0] : undefined))?.id, startDate: c.firstDay };
  }

  const table = (
    <Table<ErrorRow>
      size="small"
      rowKey="id"
      loading={loading}
      dataSource={rows}
      pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: 'Không có dòng nào' }}
      columns={[
        { title: 'Vấn đề', key: 'reason', render: (_, r) => <Tag title={r.reasonText}>{REASON_LABEL[r.reason] ?? r.reason}</Tag> },
        ...FIELDS.map((f) => ({
          title: COLUMN_TITLE[f],
          key: f,
          render: (_: unknown, r: ErrorRow) =>
            r.payload[f] ? (f === 'punch_time' ? showTime(r.payload[f]) : f === 'type' ? showType(r.payload[f]) : r.payload[f]) : <Typography.Text type="danger">(trống)</Typography.Text>,
        })),
        {
          title: '',
          key: 'act',
          fixed: 'right' as const,
          align: 'right' as const,
          render: (_, r) =>
            r.status === 'open' ? (
              <Space size={0}>
                <Button type="link" size="small" onClick={() => setDialog({ kind: 'fix', row: r })}>
                  Sửa
                </Button>
                <Button type="link" size="small" onClick={() => void setStatus(r, 'ignored')}>
                  Bỏ qua
                </Button>
              </Space>
            ) : r.status === 'ignored' && r.reason !== 'duplicate' && r.reason !== 'other_branch' ? ( // nothing to answer in those
              <Button type="link" size="small" onClick={() => void setStatus(r, 'open')}>
                Mở lại
              </Button>
            ) : null,
        },
      ]}
    />
  );

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3} style={{ marginTop: 0, marginBottom: 4 }}>
          Cần xử lý
        </Typography.Title>
        <Typography.Text type="secondary">Những chỗ hệ thống chưa hiểu. Bạn chỉ cần trả lời một lần, lần sau hệ thống tự hiểu.</Typography.Text>
      </div>

      <Space wrap>
        <Segmented<View>
          value={view}
          onChange={(v) => {
            setRows([]);
            setView(v);
          }}
          options={[
            { value: 'open', label: 'Cần xử lý' },
            { value: 'ignored', label: 'Đã bỏ qua' },
            { value: 'fixed', label: 'Đã sửa' },
          ]}
        />
        {fileId && (
          <Tag closable color="blue" onClose={() => setFileId(undefined)}>
            Chỉ file vừa nhập
          </Tag>
        )}
        {view === 'open' && questions && waiting > 0 && <Typography.Text type="secondary">{waiting} dòng đang chờ</Typography.Text>}
      </Space>

      {err && <Alert type="error" showIcon title={`Không tải được: ${err}`} />}
      {view !== 'open' && table}
      {view === 'open' && !err && questions && waiting === 0 && !loading && <Alert type="success" showIcon title="Không còn gì cần xử lý." />}

      {view === 'open' && words.length > 0 && (
        <Card size="small" title="Chữ này là Vào hay Ra?">
          {words.map((w) => (
            <Question key={w.word} name={w.word} about={`${w.rows} lượt chấm`}>
              {(['in', 'out'] as const).map((t) => (
                <Popconfirm
                  key={t}
                  title={`${w.word} là ${TYPE_LABEL[t]}?`}
                  description="Hệ thống sẽ nhớ cho cả những lần sau."
                  okText="Đúng"
                  cancelText="Huỷ"
                  onConfirm={() => explain(w, t)}
                >
                  <Button>{TYPE_LABEL[t]}</Button>
                </Popconfirm>
              ))}
              <Button type="text" onClick={() => confirmIgnore({ kind: 'word', value: w.word }, w.rows)}>
                Bỏ qua
              </Button>
            </Question>
          ))}
        </Card>
      )}

      {view === 'open' && codes.length > 0 && (
        <Card size="small" title={`Mã này là của ai? (${codes.length})`}>
          {(allCodes ? codes : codes.slice(0, FIRST_CODES)).map((c) => (
            <Question key={`${c.kind}|${c.code}`} name={c.kind === 'branch' ? `Chi nhánh ${c.code}` : c.code} about={aboutCode(c)}>
              <Button onClick={() => setDialog({ kind: 'link', code: c })}>{c.kind === 'staff' ? 'Chọn người' : 'Chọn chi nhánh'}</Button>
              {(owner || c.kind === 'staff') && <Button onClick={() => setDialog({ kind: 'new', code: c })}>{c.kind === 'staff' ? 'Người mới' : 'Chi nhánh mới'}</Button>}
              <Button type="text" onClick={() => confirmIgnore({ kind: c.kind, value: c.code }, c.rows)}>
                Bỏ qua
              </Button>
            </Question>
          ))}
          {!allCodes && codes.length > FIRST_CODES && (
            <Button type="link" style={{ paddingInline: 0, marginTop: 8 }} onClick={() => setAllCodes(true)}>
              Xem thêm {codes.length - FIRST_CODES} mã
            </Button>
          )}
        </Card>
      )}

      {view === 'open' && rows.length > 0 && (
        <Card
          size="small"
          title={`Dòng thiếu hoặc sai (${rows.length})`}
          extra={
            <Button type="text" size="small" onClick={() => confirmIgnore({ ids: rows.map((r) => r.id) }, rows.length)}>
              Bỏ qua tất cả
            </Button>
          }
        >
          {table}
        </Card>
      )}

      {/* Forgetting a word changes how every store's files are read. */}
      {owner && view === 'open' && known.length > 0 && (
        <Space wrap size={8}>
          <Typography.Text type="secondary">Đã nhớ:</Typography.Text>
          {known.map((k) => (
            <Popconfirm
              key={k.word}
              title={`Quên ${k.word}?`}
              description="Lượt chấm đã nhận vẫn giữ. Lần sau hệ thống sẽ hỏi lại."
              okText="Quên"
              cancelText="Huỷ"
              onConfirm={() => run(async () => (await forgetWord(k.word), `Đã quên ${k.word}.`))}
            >
              <Tag closable onClose={(e) => e.preventDefault()} style={{ marginInlineEnd: 0, cursor: 'pointer' }}>
                {k.word} = {TYPE_LABEL[k.type]}
              </Tag>
            </Popconfirm>
          ))}
        </Space>
      )}

      {dialog?.kind === 'fix' && <FixRowModal key={dialog.row.id} row={dialog.row} onClose={() => setDialog(null)} onSaved={closeAndLoad} />}
      {dialog?.kind === 'link' && (
        <LinkCodeModal
          key={`${dialog.code.kind}|${dialog.code.code}`}
          code={dialog.code}
          options={
            dialog.code.kind === 'staff'
              ? people.staff.map((s) => ({ value: s.id, label: `${s.name} (${s.code}, ${s.branch.code})` }))
              : people.branches.map((b) => ({ value: b.id, label: `${b.code} – ${b.name}` }))
          }
          onClose={() => setDialog(null)}
          onSaved={closeAndLoad}
        />
      )}
      {dialog?.kind === 'new' && dialog.code.kind === 'staff' && (
        <StaffModal target={newPerson(dialog.code)} branches={people.branches} today={vnToday()} onClose={() => setDialog(null)} onSaved={closeAndLoad} />
      )}
      {dialog?.kind === 'new' && dialog.code.kind === 'branch' && (
        <BranchModal target={{ branch: null, code: dialog.code.code }} onClose={() => setDialog(null)} onSaved={closeAndLoad} />
      )}
    </Space>
  );
}

/** One question: what the file says on the left, the possible answers on the right (below on a phone). */
function Question({ name, about, children }: { name: string; about: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
      <div>
        <Typography.Text strong>{name}</Typography.Text> <Typography.Text type="secondary">{about}</Typography.Text>
      </div>
      <Space size={8}>{children}</Space>
    </div>
  );
}
