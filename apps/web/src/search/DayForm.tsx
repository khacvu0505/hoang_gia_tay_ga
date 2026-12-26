// "Sửa" under one day of a person: what the day counts for, the hour, one button. The branch only on request: it is seldom wrong.
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Radio, Select } from 'antd';
import dayjs from 'dayjs';
import { loadBranches, type Branch } from '../catalog/catalog';
import { still } from '../look/motion';
import { TimeBox } from '../look/TimeBox';
import { addressOf } from '../text';
import { changed, kindsOf, saveDay, typedOf, undoDay, type Day } from './day';

type Props = { staffId: number; day: Day; onDone: (text: string) => void; onCancel: () => void };

export function DayForm({ staffId, day, onDone, onCancel }: Props) {
  const [t, setT] = useState(() => typedOf(day));
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [elsewhere, setElsewhere] = useState(!!day.at);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => void loadBranches().then(setBranches, (e: Error) => setErr(e.message)), []);

  // Under the last days the form opens below the screen: bring it, and later an error, into view.
  const form = useRef<HTMLDivElement>(null);
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' }); // in braces: new browsers return a promise, which is no clean-up
  }, [err]);

  const dm = dayjs(day.date).format('DD/MM');
  const branchId = branches?.find((b) => b.code === t.branch)?.id;
  const works = t.kind === 'full' || t.kind === 'half';
  const setAt = (v: unknown) => setT((x) => ({ ...x, at: dayjs.isDayjs(v) ? v.format('HH:mm') : null }));
  async function run(what: () => Promise<unknown>, text: string) {
    setBusy(true);
    setErr(null);
    try {
      await what();
      onDone(text);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div ref={form} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '4px 0 8px', whiteSpace: 'normal', scrollMarginBlock: 24 }}>
      <Radio.Group aria-label={`Sửa ngày ${dm}`} disabled={busy} value={t.kind} onChange={(e) => setT({ ...t, kind: e.target.value })} style={{ display: 'flex', flexWrap: 'wrap', gap: '0 12px' }}>
        {kindsOf(day).map((k) => <Radio key={k.value} value={k.value} style={{ minHeight: 44, alignItems: 'center' }}>{k.label}</Radio>)}
      </Radio.Group>
      {works && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {t.kind === 'full' && (
            <>
              <span>Giờ vào</span>
              {/* Every pick counts at once and the list opens upwards: Lưu can be pressed right after, no "Xong". */}
              <TimeBox
                aria-label={`Giờ vào ngày ${dm}`} size="large" style={{ width: 130 }} allowClear placeholder="Không rõ" disabled={busy} placement="topLeft" renderExtraFooter={undefined}
                value={t.at ? dayjs(`2000-01-01T${t.at}`) : null} onChange={setAt} onCalendarChange={setAt}
              />
            </>
          )}
          {elsewhere ? (
            <Select
              aria-label={`Chi nhánh ngày ${dm}`} size="large" style={{ width: 300, maxWidth: '100%' }} disabled={busy || !branches} value={t.branch} onChange={(branch) => setT({ ...t, branch })}
              showSearch={{ optionFilterProp: 'label' }} options={(branches ?? []).map((b) => ({ value: b.code, label: `${b.code} – ${addressOf(b.name)}` }))}
            />
          ) : (
            <Button type="link" disabled={busy} onClick={() => setElsewhere(true)}>Làm ở chi nhánh khác?</Button>
          )}
        </div>
      )}
      {err && <Alert type="error" showIcon title={err} />}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Button type="primary" size="large" loading={busy} disabled={!changed(day, t) || branchId === undefined} onClick={() => void run(() => saveDay(staffId, day.date, { kind: t.kind!, branchId: branchId!, at: t.kind === 'full' ? t.at : null }), `Đã sửa ngày ${dm}.`)}>Lưu</Button>
        <Button size="large" disabled={busy} onClick={onCancel}>Hủy</Button>
        {day.edited && <Button size="large" type="link" disabled={busy} onClick={() => void run(() => undoDay(staffId, day.date), `Đã lấy lại số gốc của ngày ${dm}.`)}>Bỏ sửa, lấy lại số gốc</Button>}
      </div>
    </div>
  );
}
