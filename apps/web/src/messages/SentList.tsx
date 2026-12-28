// Lịch sử gửi: what went out, newest day first. Only what Zalo tells us; in the trial nothing went out.
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Input } from 'antd';
import { Seg } from '../look/Look';
import { GhostRows } from '../look/Waiting';
import { PayWindow } from '../payroll/PayWindow';
import { clock, count, type History, loadHistory, longDay, type Sent, sentText, type Show } from './messages';

const SHOW: [Show, string][] = [['all', 'Tất cả'], ['arrived', 'Đã tới máy'], ['waiting', 'Đang chờ'], ['failed', 'Không gửi được']];
const DEBOUNCE_MS = 250;

export function SentList({ onSee, onClose }: { /** with the name of the template */ onSee: (template: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [asked, setAsked] = useState<{ q: string; show: Show; page: number }>({ q: '', show: 'all', page: 1 });
  const [got, setGot] = useState<(History & { page: number }) | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const last = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setAsked((a) => (a.q === text.trim() ? a : { ...a, q: text.trim(), page: 1 })), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => {
    const mine = ++last.current; // a slow older answer must not replace a newer one
    setLoading(true);
    loadHistory(asked.q, asked.show, asked.page)
      .then(
        (h) => {
          if (mine !== last.current) return;
          setErr(null);
          // The next part goes under what is there. A row that moved down meanwhile comes twice: once is enough.
          setGot((b) => ({ ...h, page: asked.page, rows: asked.page === 1 || !b ? h.rows : [...b.rows, ...h.rows.filter((r) => !b.rows.some((x) => x.id === r.id))] }));
        },
        (e: Error) => mine === last.current && setErr(`Không tải được lịch sử: ${e.message}`),
      )
      .finally(() => mine === last.current && setLoading(false));
  }, [asked]);

  const days = new Map<string, Sent[]>();
  for (const r of got?.rows ?? []) days.set(r.day, [...(days.get(r.day) ?? []), r]);
  const total = got?.counts[asked.show] ?? 0;
  return (
    <PayWindow tall title="Lịch sử gửi" width={820} err={err} busy={false} onClose={onClose}>
      {got?.trial && <Alert type="info" showIcon className="hg-ms-tip" title="Đây là các lần chạy thử. Chưa có tin nào tới máy khách." />}
      <div className="hg-ms-filter">
        <Input allowClear aria-label="Tìm khách" placeholder="Tìm tên khách hoặc số điện thoại" value={text} onChange={(e) => setText(e.target.value)} />
        {got && !got.trial && <Seg swipe label="Lọc theo kết quả" value={asked.show} onChange={(show) => setAsked((a) => ({ ...a, show, page: 1 }))} options={SHOW.map(([value, label]) => ({ value, label: `${label} (${count(got.counts[value])})` }))} />}
      </div>
      {!got && !err && <GhostRows n={10} d={58} p={82} kind="two" />}
      <div className={loading && got && asked.page === 1 ? 'hg-old' : undefined} aria-busy={loading}>
        {[...days].map(([day, rows]) => (
          <section key={day} aria-label={longDay(day)}>
            <p className="hg-ms-day"><b>{longDay(day)}</b>, {count(rows[0].dayTotal)} tin</p>
            {rows.map((r) => {
              const s = sentText(r, got!.trial);
              return (
                <div key={r.id} className="hg-ms-sent">
                  <span className="hg-n">{clock(r.at)}</span>
                  <span><b>{r.name ?? 'Chưa có tên'}</b><span className="hg-lb">{r.phone}</span></span>
                  <span><button type="button" className="hg-b hg-name" title="Xem tin khách nhận được" onClick={() => onSee(r.template)}>{r.template}</button></span>
                  <span className={`res ${s.tone}`}><span>{s.text}{s.more && <span className="hg-lb">{s.more}</span>}</span></span>
                </div>
              );
            })}
          </section>
        ))}
        {got && !got.rows.length && <p className="hg-lb">{asked.q || asked.show !== 'all' ? 'Không có tin nào khớp.' : 'Chưa gửi tin nào.'}</p>}
      </div>
      {got && got.rows.length < total && <Button block loading={loading && asked.page > 1} style={{ marginTop: 12 }} onClick={() => setAsked((a) => ({ ...a, page: got.page + 1 }))}>Xem thêm</Button>}
    </PayWindow>
  );
}
