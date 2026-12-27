// Two short lists of the whole company, one choice for each person:
// "extra" = who had too many days off, take more off or let them off; "full" = who has no attendance (managers), pay the whole month.
import { useState } from 'react';
import { App, Button, Checkbox } from 'antd';
import { monthLabel, vnNumber } from '../dashboard/month';
import { useAskBeforeLeaving } from '../leave';
import { Seg } from '../look/Look';
import { type Line, manyOff, type Paid, type PayBook, payOf, type PayRow, saveLines, vnd, wholeMonth } from './pay';
import { PayWindow } from './PayWindow';
import { jobOf } from './scope';

/** "QL chi nhánh", "Quản lý": the people the client pays without attendance. Anybody else may just be missing from it, so somebody has to tick them. */
const boss = (title: string) => /^(ql|quản lý)(?!\p{L})/iu.test(title.normalize('NFC').trim());

export function PayChoice({ kind, street, book, onClose, onSaved }: { kind: 'extra' | 'full'; street: (r: PayRow) => string; book: PayBook; onClose: () => void; onSaved: () => void }) {
  const { message } = App.useApp();
  const extra = kind === 'extra';
  // As it was when the window opened: nobody leaves the list while somebody chooses.
  const [people] = useState(() => (extra ? manyOff(book).sort((a, b) => b.pay!.off! - a.pay!.off!) : wholeMonth(book)));
  /** extra: let off. full: paid for the whole month. */
  const [yes, setYes] = useState<Record<number, boolean>>(() => Object.fromEntries(people.map((r) => [r.staffId, extra ? r.line.noExtra : boss(r.line.title)])));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const lineOf = (r: Paid): Line => (extra ? { ...r.line, noExtra: yes[r.staffId] } : yes[r.staffId] ? { ...r.line, off: 0 } : r.line);
  const changed = people.filter((r) => (extra ? yes[r.staffId] !== r.line.noExtra : yes[r.staffId]));
  const ask = useAskBeforeLeaving(touched && changed.length > 0 && !busy, 'Lựa chọn của bạn chưa được lưu.');
  const choose = (id: number, v: boolean) => {
    setYes((y) => ({ ...y, [id]: v }));
    setTouched(true);
  };
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await saveLines(book.month, changed.map((r) => ({ staffId: r.staffId, ...lineOf(r) })));
      void message.success(extra ? `Đã lưu ${changed.length} người.` : `Đã tính đủ công cho ${changed.length} người.`);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const { freeOff, factor } = book.rule;
  return (
    <PayWindow
      width={720}
      err={err}
      busy={busy}
      title={extra ? `Nghỉ hơn ${vnNumber(freeOff)} ngày, tháng ${monthLabel(book.month)}` : `Không có chấm công, tháng ${monthLabel(book.month)}`}
      onClose={() => ask(onClose)}
      footer={<Button size="large" type="primary" loading={busy} disabled={!changed.length} style={{ minWidth: 110 }} onClick={() => void save()}>{extra ? 'Lưu' : 'Tính đủ công'}{changed.length > 0 && `${extra ? '' : ' cho'} ${changed.length} người`}</Button>}
    >
      <p className="hg-lb" style={{ margin: '0 0 8px' }}>
        {extra
          ? `Trừ thêm: mỗi ngày nghỉ trừ ${vnNumber(factor)} ngày lương. Miễn: nghỉ ngày nào trừ ngày đó. Chỉ tính cho tháng này, tháng sau chọn lại.`
          : 'Tích người được trả đủ tháng, quản lý đã được tích sẵn. Ai có nghỉ thì bỏ tích, rồi bấm tên người đó ở bảng lương để gõ số ngày nghỉ. Tháng sau app tự tính đủ công cho người được tích.'}
      </p>
      <div>
        {people.map((r) => {
          const p = payOf(lineOf(r), r.staffId, book);
          const net = p.net ?? p.beforeFine;
          const who = <>{r.name}<span className="hg-lb" style={{ display: 'block' }}>{[r.code, jobOf(r.line.title), street(r)].filter(Boolean).join(' · ')}</span></>;
          return (
            <div className="hg-choice" key={r.staffId}>
              {extra ? <div className="who">{who}</div> : <Checkbox className="who" disabled={busy} checked={yes[r.staffId]} onChange={(e) => choose(r.staffId, e.target.checked)}>{who}</Checkbox>}
              {extra && <div className="off">Nghỉ {vnNumber(p.off!)} ngày{p.extra > 0 && <span className="hg-lb" style={{ display: 'block' }}>trừ thêm {p.extra.toLocaleString('vi-VN')} ngày</span>}</div>}
              {extra && <Seg label={`Cách trừ của ${r.name}`} value={yes[r.staffId] ? 'free' : 'more'} onChange={(v) => choose(r.staffId, v === 'free')} options={[{ value: 'more', label: 'Trừ thêm', disabled: busy }, { value: 'free', label: 'Miễn', disabled: busy }]} />}
              <div className="net">{net === null ? <span className="hg-lb">chưa tính</span> : <b className="hg-n" style={net < 0 ? { color: 'var(--down)' } : undefined}>{vnd(net)}</b>}</div>
            </div>
          );
        })}
      </div>
    </PayWindow>
  );
}
