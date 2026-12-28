// Who gets what: one row for each message, by the time since the last repair. A group without a message keeps its place.
import { Button, Switch } from 'antd';
import { afterText, count, GROUP_NAME, GROUP_ORDER, type Group, inOrder, type Message, type Overview, peopleText, planText, STATE_NAME, usualWait, waitText } from './messages';

type On = { see: (template: string) => void; edit: (m: Message) => void; add: (g: Group) => void; run: (m: Message) => void; stop: (m: Message) => void };

export function MessageRows({ data, today, busy, on }: { data: Overview; today: string; /** id of the message being changed */ busy: number | null; on: On }) {
  return (
    <div className="hg-card hg-ms-rows">
      {GROUP_ORDER.flatMap((g) => {
        const own = inOrder(data.messages).filter((m) => m.group === g);
        return own.length ? own.map((m) => <Row key={m.id} m={m} trial={data.trial} today={today} busy={busy === m.id} on={on} />) : [<Empty key={g} g={g} wait={usualWait(g, data.groups[g].waits)} onAdd={() => on.add(g)} />];
      })}
      <div className="hg-ms-row">
        <div className="when">Chưa có lần sửa nào</div>
        <div className="who"><b>Chưa từng sửa xe</b></div>
        <p className="what hg-lb">Zalo không cho gửi tin tới khách chưa từng giao dịch.</p>
        <div className="ctl"><span className="tag">Không gửi</span></div>
      </div>
    </div>
  );
}

function Row({ m, trial, today, busy, on }: { m: Message; trial: boolean; today: string; busy: boolean; on: On }) {
  const live = m.state === 'running' || m.state === 'soon';
  return (
    <div className={`hg-ms-row${live ? ' run' : ''}`}>
      <div className="when"><b className="hg-n">{waitText(m.waitN, m.waitUnit)}</b> {afterText(m.group)}</div>
      <div className="who">
        <b>{GROUP_NAME[m.group]}</b>
        <span className="hg-lb">{peopleText(m, today)}</span>
      </div>
      <div className="what">
        Gửi tin <button type="button" className="hg-b hg-name" title="Xem tin khách nhận được" onClick={() => on.see(m.template.key)}>{m.template.name}</button>
        <span className="hg-lb">{planText(m)}</span>
      </div>
      <div className="sent">{m.sentMonth ? <><b className="hg-n">{count(m.sentMonth)}</b> tin {trial && 'thử '}tháng này</> : <span className="hg-lb">Chưa gửi tin nào</span>}</div>
      <div className="ctl">
        <span className={`state ${m.state}`}>
          {STATE_NAME[m.state]}
          {/* An ended one runs again by a later end day, in the form. */}
          {m.state !== 'ended' && <Switch checked={live} loading={busy} aria-label={`Chạy tin ${m.template.name}, ${waitText(m.waitN, m.waitUnit)} ${afterText(m.group)}`} onChange={(v) => (v ? on.run(m) : on.stop(m))} />}
        </span>
        <button type="button" className="hg-b hg-lk" aria-label={`Sửa tin ${m.template.name}, ${waitText(m.waitN, m.waitUnit)}`} onClick={() => on.edit(m)}>Sửa</button>
      </div>
    </div>
  );
}

const Empty = ({ g, wait, onAdd }: { g: Group; wait: { n: number; unit: 'day' | 'month' }; onAdd: () => void }) => (
  <div className="hg-ms-row">
    <div className="when"><b className="hg-n">{waitText(wait.n, wait.unit)}</b> {afterText(g)}</div>
    <div className="who"><b>{GROUP_NAME[g]}</b></div>
    <p className="what hg-lb">Chưa có tin nào cho nhóm này.</p>
    <div className="ctl"><Button onClick={onAdd} aria-label={`Thêm tin cho nhóm ${GROUP_NAME[g].toLowerCase()}`}>Thêm tin</Button></div>
  </div>
);
