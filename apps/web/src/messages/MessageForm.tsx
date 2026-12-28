// Add or change one message. A new one is a Nháp until "Chạy" is pressed in the question after "Lưu và chạy".
import { useRef, useState } from 'react';
import { App, Button, DatePicker, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useAskBeforeLeaving } from '../leave';
import { PayWindow } from '../payroll/PayWindow';
import { vndExact } from '../sales/sales';
import { DAY_FORMATS } from '../text';
import { dayError, dmy, type Group, GROUP_NAME, GROUP_ORDER, type Input, type Message, type Overview, plusDays, runMessage, sampleDay, saveMessage, STATE_NAME, stopMessage, usualWait, timeText, waitText } from './messages';
import { RunQuestion } from './RunQuestion';
import { ZaloCard } from './ZaloCard';

const D = 'YYYY-MM-DD';
const toDay = (d: Dayjs | null) => d?.format(D) ?? null;

/** `onSaved`: something was saved, load again. The window closes itself through `onClose`. */
export function MessageForm({ m, group: asked, data, today, onSaved, onClose }: { m: Message | null; group: Group; data: Overview; today: string; onSaved: () => void; onClose: () => void }) {
  const { message } = App.useApp();
  const tomorrow = plusDays(today, 1);
  const live = m !== null && m.state !== 'draft';
  const started = m?.started ?? false;
  const usual = (g: Group) => usualWait(g, data.groups[g].waits);
  const [group, setGroup] = useState<Group>(m?.group ?? asked);
  const [wait, setWait] = useState(m ? { n: m.waitN, unit: m.waitUnit } : usual(asked));
  const [template, setTemplate] = useState(m?.template.key ?? data.groups[asked].templates[0].key);
  const [hour, setHour] = useState(m?.hour ?? 9);
  // A Nháp whose start day has passed starts tomorrow at the earliest.
  const [start, setStart] = useState<string | null>(m && (started || m.startDay > tomorrow) ? m.startDay : tomorrow);
  const [end, setEnd] = useState<string | null>(m?.endDay ?? null);
  const [touched, setTouched] = useState(false);
  const [question, setQuestion] = useState<Input | null>(null);
  const [busy, setBusy] = useState<'save' | 'stop' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const saved = useRef<number | null>(m?.id ?? null); // saved, but starting it failed: the next try must not make a second one
  const leave = useAskBeforeLeaving(touched, 'Những gì vừa nhập sẽ mất.');

  const { waits, templates } = data.groups[group];
  const chosen = templates.find((t) => t.key === template) ?? templates[0];
  const wrong = dayError(start, end, started, today);
  const input = (): Input => ({ group, waitN: wait.n, waitUnit: wait.unit, template: chosen.key, hour, startDay: start!, endDay: end });
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setTouched(true); setErr(null); };
  const pickGroup = change((g: Group) => {
    setGroup(g);
    setWait(usual(g));
    setTemplate(data.groups[g].templates[0].key);
  });

  async function work(kind: 'save' | 'stop', job: () => Promise<unknown>, done: string) {
    setBusy(kind);
    setErr(null);
    try {
      await job();
      message.success(done);
      onSaved();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  }
  const save = () => work('save', () => saveMessage(saved.current, input()), live ? 'Đã lưu.' : 'Đã lưu nháp. App không gửi tin này.');
  const toDraft = () => work('stop', async () => {
    await stopMessage(m!.id);
    if (touched) await saveMessage(m!.id, input());
  }, 'Đã chuyển về nháp. App ngừng gửi tin này.');
  const run = async () => {
    saved.current = (await saveMessage(saved.current, input())).id;
    onSaved();
    const { liveFrom } = await runMessage(saved.current);
    message.success(`Đã bật. Tin đầu tiên gửi lúc ${timeText(hour, liveFrom, today)}.`, 5);
    onSaved();
    onClose();
  };

  return (
    <PayWindow
      title={m ? 'Sửa tin nhắn' : 'Thêm tin nhắn'}
      width={860}
      err={err}
      busy={busy !== null}
      onClose={() => leave(onClose)}
      footer={live ? (
        <>
          <span className="hg-ms-now">{m.state === 'ended' ? 'Tin này đã kết thúc. Đổi ngày kết thúc để chạy tiếp.' : <>Tin này <b>{STATE_NAME[m.state].toLowerCase()}</b>{m.liveBy && `, do ${m.liveBy} bật`}.</>}</span>
          <Button loading={busy === 'stop'} disabled={busy === 'save' || !!wrong && touched} onClick={() => void toDraft()}>Chuyển về nháp</Button>
          <Button type="primary" loading={busy === 'save'} disabled={!!wrong || busy === 'stop'} onClick={() => void save()}>Lưu</Button>
        </>
      ) : (
        <>
          <Button loading={busy === 'save'} disabled={!!wrong} onClick={() => void save()}>Lưu nháp</Button>
          <Button type="primary" disabled={!!wrong || busy !== null} onClick={() => setQuestion(input())}>Lưu và chạy</Button>
        </>
      )}
    >
      <div className="hg-ms-form">
        <div className="boxes">
          <label>
            <span>Gửi cho khách nào</span>
            <Select value={group} onChange={pickGroup} disabled={started || !!m?.sentMonth} options={GROUP_ORDER.map((g) => ({ value: g, label: GROUP_NAME[g] }))} />
          </label>
          <label>
            <span>Gửi sau bao lâu</span>
            <Select value={`${wait.n} ${wait.unit}`} onChange={(v) => change(setWait)(waits.find((w) => `${w.n} ${w.unit}` === v)!)} options={waits.map((w) => ({ value: `${w.n} ${w.unit}`, label: waitText(w.n, w.unit) }))} />
            <small>Tính từ {group === 'repaired' ? 'ngày sửa xe xong' : 'lần sửa xe gần nhất'}</small>
          </label>
          <label>
            <span>Giờ gửi</span>
            <Select value={hour} onChange={change(setHour)} options={data.hours.map((h) => ({ value: h, label: `${h}:00` }))} />
            <small>App tự gửi mỗi ngày vào giờ này</small>
          </label>
          <div>
            <div className="days">
              <label>
                <span>Bắt đầu</span>
                <DatePicker format={DAY_FORMATS} allowClear={false} disabled={started} minDate={started ? undefined : dayjs(tomorrow)} value={start ? dayjs(start) : null} onChange={(d) => change(setStart)(toDay(d))} />
              </label>
              <label>
                <span>Kết thúc <i>(không bắt buộc)</i></span>
                <DatePicker format={DAY_FORMATS} placeholder="Chưa đặt" minDate={dayjs(started ? today : start ?? tomorrow)} status={wrong && end ? 'error' : undefined} value={end ? dayjs(end) : null} onChange={(d) => change(setEnd)(toDay(d))} />
              </label>
            </div>
            <small role="status" className={wrong ? 'bad' : undefined}>{wrong ?? (end ? `Gửi lần cuối ngày ${dmy(end)}, rồi tự dừng.` : 'Để trống ngày kết thúc thì chạy tới khi bạn tắt.')}</small>
          </div>
          {templates.length > 1 ? (
            <label>
              <span>Mẫu tin</span>
              <Select value={chosen.key} onChange={change(setTemplate)} disabled={started || !!m?.sentMonth} options={templates.map((t) => ({ value: t.key, label: t.name }))} />
            </label>
          ) : <div><span className="lab">Mẫu tin</span>{chosen.name}</div>}
        </div>
        <div className="see">
          <p className="hg-lb">Khách sẽ nhận tin như thế này (ví dụ)</p>
          <ZaloCard template={chosen.key} day={sampleDay(today, wait.n, wait.unit)} />
          <p className="hg-lb">{vndExact(chosen.price)} mỗi tin, chưa VAT và phụ phí nút bấm.</p>
        </div>
      </div>
      {question && <RunQuestion id={saved.current} input={question} template={chosen.name} today={today} trial={data.trial} onRun={run} onClose={() => setQuestion(null)} />}
    </PayWindow>
  );
}
