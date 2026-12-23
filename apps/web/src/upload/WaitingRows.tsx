// "Cần bạn trả lời", under the file box of Nhập chấm công: what the app could not work out, asked as questions.
// One answer settles every row behind it.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, App, Button, Card, Popconfirm, Space, Tag, Typography } from 'antd';
import { api } from '../api';
import { useMe } from '../auth/auth';
import { BranchModal } from '../catalog/BranchModal';
import { loadBranches, loadStaff, rebuildError, retryText, type Branch, type Staff } from '../catalog/catalog';
import { StaffModal } from '../catalog/StaffModal';
import { todoChanged } from '../todo';
import { DoneRows } from './DoneRows';
import { FixRowModal, type ErrorRow } from './FixRowModal';
import { LinkCodeModal } from './LinkCodeModal';
import { aboutCode, answerCount, answerWord, ignoreRows, loadQuestions, type Questions, type WaitingCode, type WaitingWord } from './questions';
import { RowsTable } from './RowsTable';

type Dialog = { kind: 'link' | 'new'; code: WaitingCode } | { kind: 'fix'; row: ErrorRow } | null;
type Props = {
  /** Only the rows of this file. */
  fileId?: number;
  onAllFiles: () => void;
  /** Goes up when a link asked for this part of the page: scroll here. */
  jump: number;
  /** Something was settled: the list of files shows how many rows wait. */
  onChanged: () => void;
};

const TYPE_LABEL = { in: 'Vào', out: 'Ra' } as const;
const FIRST_CODES = 5; // a long list looks like endless work; the rest is one click away
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export function WaitingRows({ fileId, onAllFiles, jump, onChanged }: Props) {
  const owner = useMe().role === 'owner';
  const { message, modal } = App.useApp();
  const [data, setData] = useState<{ questions: Questions; rows: ErrorRow[]; staff: Staff[]; branches: Branch[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [allCodes, setAllCodes] = useState(false);
  const [showRows, setShowRows] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const box = useRef<HTMLDivElement>(null);
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    const n = ++lastLoad.current; // a slower, older answer must not replace a newer one
    const q = new URLSearchParams({ kind: 'attendance', status: 'open', single: '1' });
    if (fileId) q.set('fileId', String(fileId));
    try {
      const [rows, questions, staff, branches] = await Promise.all([api<ErrorRow[]>(`/errors?${q}`), loadQuestions(fileId), loadStaff(), loadBranches()]);
      if (n !== lastLoad.current) return;
      setData({ questions, rows, staff, branches });
      setErr(null);
    } catch (e) {
      if (n === lastLoad.current) setErr((e as Error).message);
    }
  }, [fileId]);
  useEffect(() => void load(), [load]);

  const ready = data !== null;
  useEffect(() => {
    if (jump && ready) box.current?.scrollIntoView({ block: 'start' });
  }, [jump, ready]);

  const changed = async () => {
    todoChanged();
    onChanged();
    await load();
  };
  /** Runs one answer, says what it did, and shows what is left. */
  async function run(work: () => Promise<string>) {
    try {
      message.success(await work(), 5);
    } catch (e) {
      message.error((e as Error).message, 6);
    }
    await changed();
  }
  const explain = (w: WaitingWord, type: 'in' | 'out') =>
    run(async () => {
      const { retry } = await answerWord(w.word, type);
      const failed = rebuildError(retry.summary);
      return [`Đã nhớ: ${w.word} là ${TYPE_LABEL[type]}.`, retryText(retry), failed && `Số liệu chưa được cập nhật: ${failed}`].filter(Boolean).join(' ');
    });
  const confirmIgnore = (what: Parameters<typeof ignoreRows>[0], n: number) =>
    modal.confirm({
      title: `Bỏ qua ${n} dòng?`,
      content: 'Các dòng này sẽ không được tính công. Bạn có thể mở lại trong "Xem dòng đã xử lý".',
      okText: 'Bỏ qua',
      cancelText: 'Huỷ',
      onOk: () => run(async () => `Đã bỏ qua ${(await ignoreRows(what)).ignored} dòng.`),
    });
  const ignoreOne = (r: ErrorRow) =>
    run(async () => {
      await api(`/errors/${r.id}`, { method: 'PATCH', json: { status: 'ignored' } });
      return 'Đã bỏ qua dòng này.';
    });
  const closeAndLoad = () => {
    setDialog(null);
    void changed();
  };

  /** A new person starts with what the rows already say; the branch only when all of them agree. */
  function newPerson(c: WaitingCode) {
    const branches = data?.branches ?? [];
    const only = c.branchCodes.length === 1 ? c.branchCodes[0] : undefined;
    const branch = branches.find((b) => b.code === only || b.aliases.some((a) => a.code === only));
    return { staff: null, code: c.code, branchId: (branch ?? (branches.length === 1 ? branches[0] : undefined))?.id, startDate: c.firstDay };
  }

  if (!data) return err ? <Alert type="error" showIcon title={`Không tải được các dòng cần xử lý: ${err}`} /> : null;
  const { questions, rows, staff, branches } = data;
  const { codes, words, known } = questions;
  const n = answerCount(questions, rows.length);

  return (
    <div ref={box} style={{ scrollMarginTop: 72 }}>
      <Card
        size="small"
        title={n > 0 ? `Cần bạn trả lời (${n})` : '✓ Không còn gì cần trả lời'}
        extra={<a onClick={() => setShowDone(true)}>Xem dòng đã xử lý</a>}
        styles={n > 0 || err || fileId ? undefined : { header: { borderBottom: 'none' }, body: { display: 'none' } }}
      >
        {err && <Alert type="error" showIcon title={`Không tải được: ${err}`} />}
        {fileId && (
          <Tag closable onClose={onAllFiles} style={{ marginInlineEnd: 8 }}>
            Chỉ file vừa chọn
          </Tag>
        )}
        {n > 0 && <Typography.Text type="secondary">Trả lời một lần, lần sau hệ thống tự hiểu.</Typography.Text>}

        {words.length > 0 && (
          <Group title="Chữ này là Vào hay Ra?">
            {words.map((w) => (
              <Question key={w.word} name={w.word} about={`${w.rows} lượt chấm`}>
                {(['in', 'out'] as const).map((t) => (
                  <Popconfirm key={t} title={`${w.word} là ${TYPE_LABEL[t]}?`} description="Hệ thống sẽ nhớ cho cả những lần sau." okText="Đúng" cancelText="Huỷ" onConfirm={() => explain(w, t)}>
                    <Button>{TYPE_LABEL[t]}</Button>
                  </Popconfirm>
                ))}
                <Button type="text" onClick={() => confirmIgnore({ kind: 'word', value: w.word }, w.rows)}>
                  Bỏ qua
                </Button>
              </Question>
            ))}
          </Group>
        )}

        {codes.length > 0 && (
          <Group title={`Mã này là của ai? (${codes.length})`}>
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
              <Button type="link" style={{ paddingInline: 0 }} onClick={() => setAllCodes(true)}>
                Xem thêm {codes.length - FIRST_CODES} mã
              </Button>
            )}
          </Group>
        )}

        {rows.length > 0 && (
          <Group title="Dòng bị lỗi trong file">
            <Question name={`${rows.length} dòng`} about="thiếu mã nhân viên, thiếu giờ hoặc giờ sai">
              <Button onClick={() => confirmIgnore({ ids: rows.map((r) => r.id) }, rows.length)}>Bỏ qua tất cả</Button>
              <Button type="text" onClick={() => setShowRows(!showRows)}>
                {showRows ? 'Thu gọn' : 'Xem từng dòng'}
              </Button>
            </Question>
            {showRows && (
              <RowsTable
                rows={rows}
                actions={(r) => (
                  <Space size={0}>
                    <Button type="link" size="small" onClick={() => setDialog({ kind: 'fix', row: r })}>
                      Sửa
                    </Button>
                    <Button type="link" size="small" onClick={() => void ignoreOne(r)}>
                      Bỏ qua
                    </Button>
                  </Space>
                )}
              />
            )}
          </Group>
        )}
      </Card>

      <DoneRows open={showDone} known={known} onClose={() => setShowDone(false)} onChanged={changed} />
      {dialog?.kind === 'fix' && <FixRowModal key={dialog.row.id} row={dialog.row} onClose={() => setDialog(null)} onSaved={closeAndLoad} />}
      {dialog?.kind === 'link' && (
        <LinkCodeModal
          key={`${dialog.code.kind}|${dialog.code.code}`}
          code={dialog.code}
          options={
            dialog.code.kind === 'staff'
              ? staff.map((s) => ({ value: s.id, label: `${s.name} (${s.code}, ${s.branch.code})` }))
              : branches.map((b) => ({ value: b.id, label: `${b.code} – ${b.name}` }))
          }
          onClose={() => setDialog(null)}
          onSaved={closeAndLoad}
        />
      )}
      {dialog?.kind === 'new' && dialog.code.kind === 'staff' && (
        <StaffModal target={newPerson(dialog.code)} branches={branches} today={vnToday()} onClose={() => setDialog(null)} onSaved={closeAndLoad} />
      )}
      {dialog?.kind === 'new' && dialog.code.kind === 'branch' && (
        <BranchModal target={{ branch: null, code: dialog.code.code }} onClose={() => setDialog(null)} onSaved={closeAndLoad} />
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ marginTop: 16 }}>
      <Typography.Text strong>{title}</Typography.Text>
      {children}
    </div>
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
