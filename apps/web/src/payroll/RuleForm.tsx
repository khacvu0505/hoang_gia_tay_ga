// "Cách tính lương": what counts for everybody. Not here: công chuẩn. In the client's table it belongs to each person (30 for all of them), so it is changed there.
import { useState } from 'react';
import { App, Button } from 'antd';
import { monthLabel } from '../dashboard/month';
import { useAskBeforeLeaving } from '../leave';
import { CountBox, MoneyBox } from './boxes';
import { type PayBook, saveRule } from './pay';
import { PayWindow } from './PayWindow';

const day = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

export function RuleForm({ book, onClose, onSaved }: { book: PayBook; onClose: () => void; onSaved: () => void }) {
  const { message } = App.useApp();
  const [r, setR] = useState<{ freeOff: number | null; factor: number | null; lateFine: number | null }>(book.rule);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { freeOff, factor, lateFine } = r;
  const locked = book.closed !== null || busy;
  const changed = (['freeOff', 'factor', 'lateFine'] as const).some((k) => r[k] !== book.rule[k]);
  const ask = useAskBeforeLeaving(changed && !busy, 'Cách tính mới chưa được lưu.');

  async function save() {
    if (freeOff === null || factor === null) return;
    setBusy(true);
    setErr(null);
    try {
      await saveRule(book.month, { stdDays: book.rule.stdDays, freeOff, factor, lateFine });
      void message.success('Đã lưu cách tính.');
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <PayWindow
      width={480}
      err={err}
      busy={busy}
      title="Cách tính lương"
      onClose={() => ask(onClose)}
      footer={!book.closed && <Button size="large" type="primary" loading={busy} disabled={locked || !changed || freeOff === null || factor === null} style={{ minWidth: 110 }} onClick={() => void save()}>Lưu</Button>}
    >
      <p className="hg-lb" style={{ margin: 0 }}>Dùng cho cả công ty, từ tháng {monthLabel(book.month)} trở đi.</p>
      <div className="hg-rule">
        <MoneyBox label="Phạt đi trễ một lần" disabled={locked} value={lateFine} placeholder="Chưa có" hint="Không phạt thì gõ 0" onChange={(v) => setR({ ...r, lateFine: v })} />
        <CountBox label="Nghỉ nhiều hơn" unit="ngày" disabled={locked} value={freeOff} onChange={(v) => setR({ ...r, freeOff: v })} />
        <CountBox label="thì mỗi ngày nghỉ trừ" unit="ngày lương" min={1} max={5} disabled={locked} value={factor} onChange={(v) => setR({ ...r, factor: v })} />
      </div>
      {freeOff !== null && factor !== null && <p className="hg-lb" style={{ margin: 0 }}>Ví dụ: nghỉ {day(freeOff)} ngày trừ {day(freeOff)} ngày lương, nghỉ {day(freeOff + 1)} ngày trừ {day((freeOff + 1) * factor)} ngày lương.</p>}
    </PayWindow>
  );
}
