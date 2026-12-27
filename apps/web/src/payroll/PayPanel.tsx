// One person's pay, in a window: the amounts of this month, days and the pay of a full month folded; beside them the result, changing while somebody types.
import { useState, type ReactNode } from 'react';
import { PlusOutlined } from '@ant-design/icons';
import { App, Button, Checkbox, Collapse, Input } from 'antd';
import { monthLabel, vnNumber } from '../dashboard/month';
import { useAskBeforeLeaving } from '../leave';
import { StaffLink } from '../search/staffLink';
import { CountBox, Fields, MoneyBox, orZero } from './boxes';
import { PARTS, pay } from './calc';
import { EMPTY, type Line, PART_LABEL, type PayBook, type PayRow, saveLines, vnd } from './pay';
import { PayWindow, usePhone } from './PayWindow';
import { printSlips } from './slip';
import { Steps } from './Steps';

/** Something about the days was typed by hand, or has to be. */
const daysTyped = (l: Line) => l.off !== null || l.late !== null || l.work !== null || l.noExtra || l.paidLeave > 0 || l.overtime > 0;

export function PayPanel({ row, street, book, onClose, onSaved }: { row: PayRow; street: string; book: PayBook; onClose: () => void; onSaved: () => void }) {
  const { message } = App.useApp();
  const [line, setLine] = useState<Line>(row.line ?? EMPTY);
  // Not used every month: only there when this person has one, or when asked for.
  const [rare, setRare] = useState(() => line.insurance !== 0 || line.transfer !== 0);
  const [workBox, setWorkBox] = useState(() => line.work !== null || !!row.attendance?.partMonth);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ask = useAskBeforeLeaving(dirty && !busy, `Lương của ${row.name} chưa được lưu.`);
  const locked = book.closed !== null;
  const set = (change: Partial<Line>) => {
    setLine((l) => ({ ...l, ...change }));
    setDirty(true);
  };
  const { attendance: a } = row;
  const result = locked && row.pay ? row.pay : pay(line, a, book.rule);
  const money = (k: 'bonus' | 'insurance' | 'advance' | 'transfer' | (typeof PARTS)[number], label: ReactNode, hint?: string, minus = false) => (
    <MoneyBox key={k} label={label} hint={hint} minus={minus} disabled={locked || busy} {...orZero(line[k])} onChange={(v) => set({ [k]: v ?? 0 })} />
  );

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await saveLines(book.month, [{ staffId: row.staffId, ...line }]);
      setDirty(false);
      void message.success(`Đã lưu lương của ${row.name}.`);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const month = (
    <section key="month">
      <div className="hg-pay-four">
        {money('advance', 'Tạm ứng')}
        {money('bonus', 'Thưởng / điều chỉnh', 'Muốn trừ tiền thì gõ dấu − ở trước', true)}
        {rare && money('insurance', 'BHXH', 'Số tiền trừ vào lương')}
        {rare && money('transfer', 'Đã chuyển khoản', 'Đã trả rồi nên trừ ra')}
      </div>
      {!rare && !locked && <Button size="large" icon={<PlusOutlined />} style={{ marginTop: 14 }} onClick={() => setRare(true)}>BHXH, chuyển khoản</Button>}
      <label style={{ display: 'block', marginTop: 14 }}><span style={{ display: 'block', marginBottom: 4 }}>Ghi chú</span><Input size="large" maxLength={200} disabled={locked || busy} value={line.note} onChange={(e) => set({ note: e.target.value })} /></label>
    </section>
  );
  const byWork = line.work !== null; // then the days off and the overtime are not in the pay (see calc.ts)
  const fromApp = a ? `${vnNumber(a.off)} ngày nghỉ, ${a.late} lần trễ` : '';
  const days = {
    key: 'days',
    label: <Folded title="Ngày công">{!a ? 'Tháng này không có chấm công, cần gõ tay' : daysTyped(line) ? 'Có số gõ tay' : `Theo chấm công: ${fromApp}`}</Folded>,
    children: (
      <>
        <p className="hg-lb" style={{ marginBottom: 12 }}>
          {a ? <>Chấm công ghi {fromApp}, đi làm {vnNumber(a.work)} ngày{a.noData ? `, ${a.noData} ngày chưa có dữ liệu` : ''}. Số mờ trong ô là số app đang dùng, chỉ gõ khi muốn đổi. <StaffLink id={row.staffId} month={book.month}>Xem từng ngày</StaffLink></> : 'Gõ số ngày nghỉ không lương (không nghỉ thì gõ 0), hoặc bấm “Trả theo số ngày đi làm”.'}
        </p>
        <Fields>
          <CountBox label="Nghỉ không lương" disabled={locked || busy || byWork} value={line.off} placeholder={a && !a.partMonth && result.off !== null ? vnNumber(result.off) : undefined} onChange={(v) => set({ off: v })} />
          <CountBox label="Nghỉ phép có lương" disabled={locked || busy} {...orZero(line.paidLeave)} onChange={(v) => set({ paidLeave: v ?? 0 })} />
          <CountBox label="Làm thêm (ngày)" disabled={locked || busy || byWork} {...orZero(line.overtime)} onChange={(v) => set({ overtime: v ?? 0 })} />
          <CountBox label="Số lần đi trễ" whole max={99} disabled={locked || busy} value={line.late} placeholder={a ? String(a.late) : undefined} onChange={(v) => set({ late: v })} />
        </Fields>
        <Checkbox style={{ minHeight: 44, alignItems: 'center' }} disabled={locked || busy || byWork} checked={line.noExtra} onChange={(e) => set({ noExtra: e.target.checked })}>
          Tháng này không trừ thêm khi nghỉ hơn {vnNumber(book.rule.freeOff)} ngày
        </Checkbox>
        {workBox ? (
          <div style={{ maxWidth: 360, marginTop: 10 }}>
            <CountBox label="Số ngày đi làm" disabled={locked || busy} value={line.work} placeholder={a?.partMonth ? vnNumber(a.work) : undefined} hint="Gõ 12 là trả lương 12 ngày, không xét ngày nghỉ và làm thêm. Xóa số thì tính lại như cũ." onChange={(v) => set({ work: v })} />
          </div>
        ) : !locked && <div style={{ marginTop: 10 }}><Button size="large" icon={<PlusOutlined />} disabled={busy} onClick={() => setWorkBox(true)}>Trả theo số ngày đi làm</Button></div>}
      </>
    ),
  };
  const full = {
    key: 'full',
    label: <Folded title="Mức lương một tháng">{result.total ? `${vnd(result.total)} đ` : 'Chưa có'}</Folded>,
    children: (
      <>
        <p className="hg-lb" style={{ marginBottom: 12 }}>{row.copiedFrom ? `Lấy từ tháng ${monthLabel(row.copiedFrom)}. ` : ''}Lương khi đi làm đủ tháng. Tháng sau tự dùng lại các số này.</p>
        <Fields>
          {PARTS.map((p) => money(p, PART_LABEL[p]))}
          <CountBox label="Công chuẩn (ngày)" hint="Lương tháng chia cho số này ra lương một ngày" whole min={1} disabled={locked || busy} value={line.stdDays} placeholder={String(book.rule.stdDays)} onChange={(v) => set({ stdDays: v })} />
          <label style={{ display: 'block', minWidth: 0 }}>
            <span style={{ display: 'block', marginBottom: 4 }}>Chức vụ</span>
            <Input size="large" maxLength={200} disabled={locked || busy} value={line.title} onChange={(e) => set({ title: e.target.value })} />
          </label>
        </Fields>
      </>
    ),
  };
  // Open from the start: what this person still needs.
  const [open] = useState(() => [...(row.line ? [] : ['full']), ...((row.line && daysTyped(row.line)) || !a ? ['days'] : [])]);
  const noSlip = locked && !row.pay ? null : !row.pay ? null : dirty ? 'Lưu xong mới in được phiếu.' : row.pay.missing === 'fine' ? 'Chưa in được phiếu vì chưa có mức phạt đi trễ.' : row.pay.missing === 'attendance' ? 'Chưa in được phiếu vì chưa có ngày công.' : null;

  const phone = usePhone();
  const net = result.net ?? result.beforeFine;
  return (
    <PayWindow
      width={900}
      err={err}
      busy={busy}
      title={<>{row.name}<span className="hg-lb" style={{ display: 'block', fontWeight: 400 }}>{row.code} · {street} · Tháng {monthLabel(book.month)}</span></>}
      onClose={() => ask(onClose)}
      footer={
        <>
          {phone && net !== null && line !== EMPTY && <span style={{ marginRight: 'auto', textAlign: 'left' }}><span className="hg-lb" style={{ display: 'block' }}>Thực nhận</span><b className="hg-n" style={{ fontSize: 20 }}>{vnd(net)} đ</b></span>}
          {row.pay && !phone && <Button size="large" disabled={noSlip !== null} onClick={() => printSlips([row], book.month, book.rule, row.code)}>In phiếu lương</Button>}
          {!locked && <Button size="large" type="primary" loading={busy} disabled={!dirty} style={{ minWidth: 110 }} onClick={() => void save()}>Lưu</Button>}
        </>
      }
    >
      <div className="hg-pay-two">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          {row.line && month}
          <Collapse defaultActiveKey={open} items={row.line ? [days, full] : [full, days]} />
          {!row.line && month}
        </div>
        <div className="hg-pay-sum">
          {line === EMPTY ? <p style={{ margin: 0 }}>Chưa có lương của người này. Gõ mức lương rồi bấm Lưu.</p> : <Steps line={line} attendance={a} pay={result} rule={book.rule} />}
          {noSlip && <p className="hg-lb" style={{ margin: '12px 0 0' }}>{noSlip}</p>}
          {row.pay && phone && <Button size="large" block style={{ marginTop: 14 }} disabled={noSlip !== null} onClick={() => printSlips([row], book.month, book.rule, row.code)}>In phiếu lương</Button>}
        </div>
      </div>
    </PayWindow>
  );
}

const Folded = ({ title, children }: { title: string; children: ReactNode }) => <span style={{ display: 'flex', flexWrap: 'wrap', gap: '0 10px', alignItems: 'baseline' }}><b style={{ fontWeight: 600 }}>{title}</b><span className="hg-lb">{children}</span></span>;
