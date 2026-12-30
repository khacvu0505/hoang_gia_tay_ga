// Nhóm Telegram: does every branch send its photos, what is broken and how to put it right. "Đọc ngay" does the same as the clock, at once, for all branches or, in "Xem", for one.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, App, Button, Card, Tag } from 'antd';
import { go } from '../App';
import { readAgain } from '../ledger/uploads';
import { GhostRows } from '../look/Waiting';
import { brandOf } from '../sales/sales';
import { addressOf } from '../text';
import { ledgerChanged } from '../todo';
import { BranchWindow, LinkWindow } from './GroupWindows';
import { ReadProgress } from './ReadProgress';
import { fixText, lastText, loadGroups, readingText, stateOf, type Group, type GroupBranch, type Groups, type Run, type State } from './telegram';
import './telegram.css';

const BUSY_MS = 3_000;
/** A new group, or a bot put right in Telegram, shows up without a reload. */
const QUIET_MS = 30_000;

export const StateText = ({ s }: { s: State }) => <span className={`tg-st ${s.look}`}>{s.text}</span>;

/** `card` draws the first card, beside the one of Chấm công; the lists stand under both. */
export function useTelegramGroups(): { card: (draw: (status: ReactNode, body: ReactNode) => ReactNode) => ReactNode; lists: ReactNode } {
  const { message } = App.useApp();
  const [data, setData] = useState<Groups | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [link, setLink] = useState<Group | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(
    () =>
      loadGroups()
        .then((d) => {
          setData(d);
          setErr(null);
        })
        .catch((e: Error) => setErr(e.message)),
    [],
  );
  useEffect(() => void load(), [load]);
  const running = data?.reading.on === true && data.reading.running;
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && void load(), running ? BUSY_MS : QUIET_MS);
    return () => clearInterval(timer);
  }, [running, load]);
  // Every photo read can add lines to approve: the number in the menu follows without a reload.
  const waiting = data?.reading.on ? data.reading.waiting : 0;
  useEffect(() => {
    ledgerChanged();
  }, [waiting, running]);

  // Over: what came of it is kept as it is now.
  useEffect(() => {
    if (!run || run.end || asking || running || !data?.reading.on) return;
    const left = run.branchId === null ? data.reading.waiting : (data.branches.find((b) => b.id === run.branchId)?.waiting ?? 0);
    setRun({ ...run, end: { left, failed: data.reading.failed } });
  }, [run, asking, running, data]);

  async function read(branchId?: number) {
    if (!data?.reading.on) return;
    setAsking(true);
    setRun({ branchId: branchId ?? null, total: branchId ? (data.branches.find((b) => b.id === branchId)?.waiting ?? 0) : data.reading.waiting, failed: data.reading.failed });
    try {
      await readAgain(branchId);
    } catch (e) {
      setRun(null);
      message.error((e as Error).message);
    }
    await load();
    setAsking(false);
  }

  if (!data) return { card: (draw) => draw(null, err ? `Không tải được: ${err}` : <GhostRows n={4} d={22} />), lists: null };
  if (!data.configured) return { card: (draw) => draw(<Tag>Chưa kết nối</Tag>, 'Chưa có mã bot Telegram nên chưa nhận được ảnh từ các nhóm.'), lists: null };

  const { reading, branches, fresh, problem } = data;
  const linked = branches.filter((b) => b.group).length;
  const today = branches.reduce((n, b) => n + b.today, 0);
  const bad = branches.filter((b) => stateOf(b).look === 'bad');
  const brands = [...new Set(branches.map((b) => brandOf(b.name)))];
  const chosen = branches.find((b) => b.id === open);
  return {
    card: (draw) =>
      draw(
        problem ? <Tag color="warning">Lỗi kết nối</Tag> : linked ? <Tag>✓ Đang nhận ảnh</Tag> : <Tag color="warning">Chưa nối nhóm</Tag>,
        <>
          {problem && <Alert type="warning" showIcon title={`Chưa nhận được ảnh mới: ${problem}`} style={{ marginBottom: 8 }} />}
          {linked}/{branches.length} chi nhánh đã nối nhóm. Hôm nay nhận {today} ảnh.
          <br />
          {readingText(reading)}
          {reading.on && reading.problem && <div>Lần đọc gần nhất: {reading.problem}</div>}
          {reading.on && reading.failed > 0 && <div>{reading.failed} ảnh không đọc được, cần chụp lại rõ hơn.</div>}
          {reading.on && reading.unsure.length > 0 && (
            <div>
              <a onClick={() => go('ledger')}>Chọn loại cho {reading.unsure.length} ảnh chưa rõ ›</a>
            </div>
          )}
          {reading.on && run?.branchId === null && <ReadProgress run={run} left={waiting} busy={asking || running} reading={reading} />}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px', marginTop: 10 }}>
            {reading.on && (
              <Button type="primary" loading={asking || running} disabled={!waiting} onClick={() => void read()}>
                {running ? 'Đang đọc' : waiting ? `Đọc ngay ${waiting} ảnh` : 'Đọc ngay'}
              </Button>
            )}
            <a onClick={() => go('ledger', 'upload=1')}>Tải ảnh lên bằng tay ›</a>
          </div>
        </>,
      ),
    lists: (
      <>
        {fresh.length + bad.length > 0 && (
          <Card size="small" title={`Cần xử lý (${fresh.length + bad.length})`}>
            <ul className="tg-todo">
              {fresh.map((g) => (
                <li key={g.id}>
                  <div>
                    <b>Nhóm mới: “{g.title}”</b>
                    <div className="tg-note">Chưa biết của chi nhánh nào, nên ảnh trong nhóm chưa được lưu. {fixText(g.bot)}</div>
                  </div>
                  <Button onClick={() => setLink(g)}>Chọn chi nhánh</Button>
                </li>
              ))}
              {bad.map((b) => (
                <li key={b.code}>
                  <div>
                    <b>
                      {b.code} · {addressOf(b.name)}
                    </b>
                    <StateText s={stateOf(b)} />
                    <div className="tg-note">
                      {fixText(b.group!.bot)} Ảnh mới nhất: {lastText(b.lastAt)}.
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Card size="small" title="Nhóm Telegram của các chi nhánh">
          <table className="tg-t">
            <thead>
              <tr>
                <th>Chi nhánh</th>
                <th className="n">Ảnh hôm nay</th>
                <th className="n">Ảnh mới nhất</th>
                <th className="s">Tình trạng</th>
                <th />
              </tr>
            </thead>
            {brands.map((brand) => (
              <tbody key={brand}>
                <tr className="brand">
                  <th colSpan={5} scope="rowgroup">
                    {brand}
                  </th>
                </tr>
                {branches.filter((b) => brandOf(b.name) === brand).map((b) => <Row key={b.id} b={b} onOpen={() => setOpen(b.id)} />)}
              </tbody>
            ))}
          </table>
        </Card>
        {link && <LinkWindow group={link} branches={branches.filter((b) => !b.group)} onClose={() => setLink(null)} onSaved={load} />}
        {chosen && <BranchWindow b={chosen} fresh={fresh} botName={data.botName} progress={reading.on && run?.branchId === chosen.id && <ReadProgress run={run} left={chosen.waiting} busy={asking || running} reading={reading} />} canRead={reading.on} busy={asking || running} onRead={() => void read(chosen.id)} onClose={() => setOpen(null)} onSaved={load} />}
      </>
    ),
  };
}

function Row({ b, onOpen }: { b: GroupBranch; onOpen: () => void }) {
  return (
    <tr>
      <td>
        <b>{b.code}</b>&ensp;{addressOf(b.name)}
      </td>
      <td className="n">
        {b.today || '–'}
        {b.today > 0 && <span className="tg-w"> ảnh</span>}
      </td>
      <td className="n last">{lastText(b.lastAt)}</td>
      <td className="s">
        <StateText s={stateOf(b)} />
      </td>
      <td className="go">
        <Button type="link" size="small" aria-label={`Xem nhóm của ${b.code}`} onClick={onOpen}>
          Xem
        </Button>
      </td>
    </tr>
  );
}
