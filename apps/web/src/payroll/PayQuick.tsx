// "Nhập tạm ứng, thưởng": what changes every month, for everybody in one list. Enter goes to the next person, as in Excel.
import { type CSSProperties, type KeyboardEvent, memo, useCallback, useMemo, useState } from 'react';
import { App, Button, Input } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { monthLabel } from '../dashboard/month';
import { useAskBeforeLeaving } from '../leave';
import { fold } from '../text';
import { MoneyInput, orZero } from './boxes';
import { type Line, type Paid, type PayBook, payOf, type PayRow, saveLines, vnd } from './pay';
import { PayWindow, usePhone } from './PayWindow';

const BOXES = [['advance', 'Tạm ứng'], ['bonus', 'Thưởng'], ['insurance', 'BHXH'], ['transfer', 'Đã chuyển khoản']] as const;
/** Not used every month: only shown when somebody has one, or when asked for. */
const RARE: string[] = ['insurance', 'transfer'];
type Boxes = readonly (typeof BOXES)[number][];
type Typed = Partial<Pick<Line, (typeof BOXES)[number][0]>>;
const PAGE = 40;

/** `rows`: the people of the brand or branch that is chosen on the page. */
export function PayQuick({ rows, where, street, book, onClose, onSaved }: { rows: PayRow[]; where: string; street: (r: PayRow) => string; book: PayBook; onClose: () => void; onSaved: () => void }) {
  const { message } = App.useApp();
  const phone = usePhone();
  const [typed, setTyped] = useState<Record<number, Typed>>({});
  const [find, setFind] = useState('');
  const [size, setSize] = useState(PAGE);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const paid = rows.filter((r): r is Paid => r.line !== null);
  const [more, setMore] = useState(false);
  const [used] = useState(() => RARE.filter((k) => paid.some((r) => r.line[k as 'insurance'] !== 0)));
  const boxes = useMemo(() => BOXES.filter(([k]) => more || !RARE.includes(k) || used.includes(k)), [more, used]);
  const changed = paid.filter((r) => BOXES.some(([k]) => (typed[r.staffId]?.[k] ?? r.line[k]) !== r.line[k]));
  const ask = useAskBeforeLeaving(changed.length > 0 && !busy, `Số mới của ${changed.length} người chưa được lưu.`);
  const found = paid.filter((r) => fold(`${r.code} ${r.name}`).includes(fold(find)));

  const type = useCallback((id: number, change: Typed) => setTyped((t) => ({ ...t, [id]: { ...t[id], ...change } })), []);
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await saveLines(book.month, changed.map((r) => ({ staffId: r.staffId, ...r.line, ...typed[r.staffId] })));
      void message.success(`Đã lưu ${changed.length} người.`);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <PayWindow
      tall
      width={1080}
      err={err}
      busy={busy}
      title={`Tạm ứng, thưởng tháng ${monthLabel(book.month)}`}
      onClose={() => ask(onClose)}
      footer={<Button size="large" type="primary" loading={busy} disabled={!changed.length} style={{ minWidth: 110 }} onClick={() => void save()}>{changed.length ? `Lưu ${changed.length} người` : 'Lưu'}</Button>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, '--boxes': boxes.length } as CSSProperties}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 16px' }}>
          <p className="hg-lb" style={{ margin: 0, flex: '1 1 260px' }}>{where}. {!phone && 'Gõ xong một người, bấm Enter để xuống người tiếp theo. '}Trừ tiền thì gõ dấu − ở trước số thưởng.</p>
          {boxes.length < BOXES.length && <Button size="large" icon={<PlusOutlined />} onClick={() => setMore(true)}>{BOXES.filter((b) => !boxes.includes(b)).map(([, l]) => l.replace('Đã c', 'c')).join(', ').replace(/^c/, 'C')}</Button>}
        </div>
        <div className="hg-quick-top">
          <Input aria-label="Tìm trong danh sách" size="large" prefix={<SearchOutlined />} placeholder="Tìm tên hoặc mã" allowClear value={find} onChange={(e) => setFind(e.target.value)} />
          <div className="hg-quick-head" aria-hidden><span>Nhân viên</span>{boxes.map(([k, label]) => <span key={k}>{label}</span>)}<span>Thực nhận</span></div>
        </div>
        <div>
          {found.slice(0, size).map((r) => <Row key={r.staffId} r={r} street={street(r)} typed={typed[r.staffId]} book={book} busy={busy} type={type} boxes={boxes} />)}
        </div>
        {!found.length && <p className="hg-lb">Không tìm thấy ai.</p>}
        {found.length > size && <Button size="large" onClick={() => setSize(size + PAGE)}>Xem thêm {Math.min(PAGE, found.length - size)} người (còn {found.length - size})</Button>}
      </div>
    </PayWindow>
  );
}

/** Enter and the arrows: the same box of the next or the last person. */
function move(e: KeyboardEvent<HTMLInputElement>) {
  const step = e.key === 'Enter' || e.key === 'ArrowDown' ? 'nextElementSibling' : e.key === 'ArrowUp' ? 'previousElementSibling' : null;
  if (!step) return;
  const row = e.currentTarget.closest('.hg-quick-row')!;
  const at = [...row.querySelectorAll('input')].indexOf(e.currentTarget);
  const box = row[step]?.querySelectorAll('input')[at];
  if (!box) return;
  e.preventDefault();
  box.focus();
  box.select();
}

const Row = memo(function Row({ r, street, typed, book, busy, type, boxes }: { r: Paid; street: string; typed: Typed | undefined; book: PayBook; busy: boolean; type: (id: number, change: Typed) => void; boxes: Boxes }) {
  const line = { ...r.line, ...typed };
  const { net, beforeFine } = payOf(line, r.staffId, book);
  const out = net ?? beforeFine;
  return (
    <div className="hg-quick-row">
      <div className="who">{r.name}<div className="hg-lb">{r.code} · {street}</div></div>
      {boxes.map(([k, label]) => (
        <label key={k}>
          <span className="hg-lb">{label}</span>
          <MoneyInput aria-label={`${label} của ${r.name}`} minus={k === 'bonus'} disabled={busy} {...orZero(line[k])} onChange={(v) => type(r.staffId, { [k]: v ?? 0 })} onKeyDown={move} />
        </label>
      ))}
      <div className="net">{out === null ? <span className="hg-lb">chưa có chấm công</span> : <b className="hg-n" style={out < 0 ? { color: 'var(--down)' } : undefined}>{vnd(out)}</b>}</div>
    </div>
  );
});
