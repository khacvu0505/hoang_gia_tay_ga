// Everybody of the next sending. A tick taken away = not this time; "Không gửi nữa" = never again.
import { useEffect, useState } from 'react';
import { App, Button, Checkbox, Input } from 'antd';
import { Seg } from '../look/Look';
import { GhostRows } from '../look/Waiting';
import { PayWindow } from '../payroll/PayWindow';
import { vndExact } from '../sales/sales';
import { addressOf, fold } from '../text';
import { chooseNext, count, dmy, GROUP_NAME, inOrder, loadNext, loadStops, type NextPerson, type Overview, setStop, timeText, waitText } from './messages';

const PART = 50;
const idOf = (p: NextPerson) => `${p.messageId}-${p.customerId}`;

/** `onChanged`: a tick or a stop was saved, the numbers of the page are old. */
export function NextList({ data, today, onSee, onChanged, onClose }: { data: Overview; today: string; onSee: (template: string) => void; onChanged: () => void; onClose: () => void }) {
  const { message } = App.useApp();
  const [people, setPeople] = useState<NextPerson[] | null>(null);
  const [stopped, setStopped] = useState<ReadonlySet<number>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<number | null>(null);
  const [find, setFind] = useState('');
  const [shown, setShown] = useState(PART);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let gone = false;
    Promise.all([loadNext(), loadStops()]).then(
      ([n, s]) => {
        if (gone) return;
        setPeople(n.people);
        setStopped(new Set(s.flatMap((x) => x.customerId ?? [])));
      },
      (e: Error) => !gone && setErr(`Không tải được danh sách: ${e.message}`),
    );
    return () => {
      gone = true;
    };
  }, []);

  const messages = inOrder(data.messages).filter((m) => people?.some((p) => p.messageId === m.id));
  const m = messages.find((x) => x.id === tab) ?? messages[0];
  const own = (people ?? []).filter((p) => p.messageId === m?.id);
  const sends = (p: NextPerson) => p.send && !stopped.has(p.customerId);
  const total = (id: number) => people!.filter((p) => p.messageId === id && sends(p)).length;
  const words = fold(find);
  const digits = find.replace(/\D/g, '').slice(-3); // only the last three can be seen
  const list = own.filter((p) => !words || (digits ? p.phone.endsWith(digits) : fold(p.name ?? '').includes(words)));
  const restart = (then: () => void) => { then(); setShown(PART); };

  async function save(p: NextPerson, job: () => Promise<unknown>, then: () => void) {
    setBusy((b) => new Set(b).add(idOf(p)));
    try {
      await job();
      then();
      onChanged();
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setBusy((b) => new Set([...b].filter((x) => x !== idOf(p))));
    }
  }
  const tick = (p: NextPerson, send: boolean) => save(p, () => chooseNext(p, send), () => setPeople((l) => l!.map((x) => (idOf(x) === idOf(p) ? { ...x, send } : x))));
  const never = (p: NextPerson, stop: boolean) => save(p, () => setStop(p.customerId, stop), () => {
    setStopped((s) => (stop ? new Set(s).add(p.customerId) : new Set([...s].filter((x) => x !== p.customerId))));
    message.success(stop ? 'Khách này sẽ không nhận tin nào nữa.' : 'Khách này nhận tin lại như thường.');
  });

  return (
    <PayWindow
      tall
      title="Khách sắp nhận tin"
      width={760}
      err={err}
      busy={busy.size > 0}
      onClose={onClose}
      footer={m && (
        <>
          <span className="hg-ms-now"><b>{count(total(m.id))} tin</b>, khoảng <b>{vndExact(total(m.id) * m.template.price)}</b>, chưa VAT.</span>
          <Button onClick={() => onSee(m.template.key)}>Xem mẫu tin</Button>
          <Button type="primary" onClick={onClose}>Xong</Button>
        </>
      )}
    >
      {!people && !err && <GhostRows n={10} d={58} p={82} kind="two" />}
      {people && !m && <p className="hg-lb">Các lần gửi tới chưa có ai.</p>}
      {messages.length > 1 && (
        <Seg swipe label="Chọn tin nhắn" value={String(m.id)} onChange={(v) => restart(() => setTab(Number(v)))} options={messages.map((x) => ({ value: String(x.id), label: `${GROUP_NAME[x.group]}, ${waitText(x.waitN, x.waitUnit)} (${count(total(x.id))})` }))} />
      )}
      {m && <p className="hg-lb hg-ms-tip">App tự gửi lúc <b>{timeText(m.hour, m.nextOn, today)}</b>, không cần bấm gì. Không muốn gửi cho ai thì bỏ dấu chọn.</p>}
      {own.length > 20 && <Input allowClear aria-label="Tìm khách" placeholder="Tìm tên khách hoặc 3 số cuối" className="hg-ms-find" value={find} onChange={(e) => restart(() => setFind(e.target.value))} />}
      {list.slice(0, shown).map((p) => {
        const off = stopped.has(p.customerId), wait = busy.has(idOf(p));
        return (
          <div key={idOf(p)} className="hg-ms-person">
            <Checkbox checked={sends(p)} disabled={off || wait} onChange={(e) => void tick(p, e.target.checked)}>
              <b>{p.name ?? 'Chưa có tên'}</b>
              <span className="hg-lb">{p.phone}</span>
            </Checkbox>
            <span className="bike">{p.bike ?? 'Chưa rõ xe'}<span className="hg-lb">Sửa ngày {dmy(p.lastRepair)}</span></span>
            {/* Only after the tick is gone: most of the time it is just "not this time". */}
            <span className="last hg-lb">
              {off ? <>Không nhận tin nữa <button type="button" className="hg-b hg-lk" disabled={wait} onClick={() => void never(p, false)}>Cho nhận lại</button></>
                : !p.send ? <>Bỏ lần này <button type="button" className="hg-b hg-lk" disabled={wait} onClick={() => void never(p, true)}>Không gửi nữa</button></>
                : addressOf(p.branch)}
            </span>
          </div>
        );
      })}
      {people && m && !list.length && <p className="hg-lb">Không có khách nào khớp.</p>}
      {list.length > shown && <Button block style={{ marginTop: 12 }} onClick={() => setShown((n) => n + PART)}>Xem thêm {count(Math.min(PART, list.length - shown))} khách (còn {count(list.length - shown)})</Button>}
    </PayWindow>
  );
}
