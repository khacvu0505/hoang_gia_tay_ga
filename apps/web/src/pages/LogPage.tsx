// Nhật ký hệ thống, for the developer: is it well now, what broke, who changed what. Opened from Kết nối phần mềm.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Input, Select } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { go } from '../App';
import { loadUsers } from '../auth/auth';
import { type Action, type Filter, KIND, loadActions, loadProblems, loadStatus, type Problem, refused, sizeOf, type State, time } from '../log/log';
import { pageName, ProblemDrawer } from '../log/ProblemDrawer';
import { Loading, Page, PageHead, Seg } from '../look/Look';
import { foldSearch, DAY_FORMATS } from '../text';

const ICON: Record<State['state'], string> = { ok: '✓', bad: '✕', off: '–' };
const COLOR: Record<State['state'], string | undefined> = { ok: 'var(--up)', bad: 'var(--down)', off: 'var(--ink2)' };
type Tab = 'problems' | 'actions';

export function LogPage() {
  const [tab, setTab] = useState<Tab>('problems');
  const [who, setWho] = useState<string>();
  const [day, setDay] = useState<Dayjs | null>(null);
  const [logins, setLogins] = useState<string[]>([]);
  const [states, setStates] = useState<State[]>([]);
  const [problems, setProblems] = useState<Problem[] | null>(null);
  const [actions, setActions] = useState<{ rows: Action[]; more: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const date = day?.format('YYYY-MM-DD');

  const load = useCallback(async () => {
    const f: Filter = { who, day: date };
    setBusy(true);
    // Each part by itself: when one fails, the others still tell something.
    const said = await Promise.all([
      loadStatus().then(setStates),
      loadProblems(f).then(setProblems),
      loadActions(f).then(setActions),
    ].map((p) => p.then(() => null, (e: Error) => e.message)));
    setErr(said.find((x) => x !== null) ?? null);
    setBusy(false);
  }, [who, date]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    loadUsers().then((u) => setLogins(u.map((x) => x.login)), () => {}); // only the choices of the filter
  }, []);

  async function older() {
    setBusy(true);
    try {
      const next = await loadActions({ who, day: date }, actions!.rows.at(-1)!.id);
      setActions((a) => ({ rows: [...a!.rows, ...next.rows], more: next.more }));
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <Page>
      <PageHead
        above={<a onClick={() => go('sources')}>‹ Kết nối phần mềm</a>}
        title="Nhật ký hệ thống"
        actions={
          <Button icon={<ReloadOutlined />} loading={busy} onClick={() => void load()}>
            Tải lại
          </Button>
        }
      >
        Dành cho kỹ thuật viên. Giữ 90 ngày.
      </PageHead>
      {err && <Alert type="error" showIcon title={`Không tải được: ${err}`} description="Nếu cả trang đều lỗi, xem log của máy chủ." />}

      <section className="hg-card" aria-label="Hệ thống lúc này" style={{ display: 'grid', gap: '10px 28px', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        {states.length === 0 && <Loading small />}
        {states.map((s) => (
          <div key={s.name} style={{ overflowWrap: 'anywhere' }}>
            <b>
              <span style={{ color: COLOR[s.state] }}>{ICON[s.state]}</span> {s.name}
            </b>
            <div style={{ color: s.state === 'bad' ? 'var(--down)' : 'var(--ink2)' }}>{s.text}</div>
          </div>
        ))}
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <Seg<Tab> label="Xem" value={tab} onChange={setTab} options={[{ value: 'problems', label: 'Lỗi' }, { value: 'actions', label: 'Thao tác' }]} />
        <Select allowClear showSearch={foldSearch} aria-label="Người dùng" placeholder="Mọi người" value={who} onChange={setWho} style={{ width: 150 }} options={logins.map((l) => ({ value: l, label: l }))} />
        <DatePicker aria-label="Ngày" placeholder="Mọi ngày" format={DAY_FORMATS} value={day} onChange={setDay} style={{ width: 150 }} />
        <Input.Search aria-label="Mã lỗi" placeholder="Mã lỗi, ví dụ HG-7K2F" allowClear style={{ width: 240 }} onSearch={(v) => v.trim() && setCode(v.trim().toUpperCase())} />
      </div>

      <section className="hg-card">
        {tab === 'problems' ? (
          <>
            {problems === null && !err && <Loading small />}
            {problems?.length === 0 && 'Không có lỗi nào.'}
            {problems?.map((p, i) => (
              <button key={p.code} type="button" className="hg-b" onClick={() => setCode(p.code)} style={{ ...ROW, borderTop: i ? '1px solid var(--line)' : undefined }}>
                <span style={{ flex: '1 1 320px', minWidth: 0, overflowWrap: 'anywhere' }}>
                  <b style={{ color: 'var(--acc)' }}>{p.code}</b> <b>{p.text}</b>
                  <span style={SMALL}>
                    {KIND[p.kind]}, {p.route}
                    {p.page && `, trang ${pageName(p.page)}`}
                  </span>
                </span>
                <span>
                  {sizeOf(p)}
                  <span style={SMALL}>{time(p.last)}</span>
                </span>
              </button>
            ))}
          </>
        ) : (
          <>
            {actions === null && !err && <Loading small />}
            {actions?.rows.length === 0 && 'Không có thao tác nào.'}
            {actions?.rows.map((a, i) => (
              <div key={a.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '0 14px', padding: '8px 0', borderTop: i ? '1px solid var(--line)' : undefined }}>
                <span style={{ color: 'var(--ink2)', width: 108 }}>{time(a.at)}</span>
                <span style={{ flex: '1 1 260px', minWidth: 0, overflowWrap: 'anywhere', color: refused(a) ? 'var(--down)' : undefined }}>
                  <b>{a.who ?? 'Không rõ'}</b> {refused(a) && '✕ '}
                  {a.text}
                </span>
              </div>
            ))}
            {actions?.more && (
              <Button loading={busy} onClick={() => void older()} style={{ marginTop: 8 }}>
                Xem cũ hơn
              </Button>
            )}
          </>
        )}
      </section>
      <ProblemDrawer code={code} onClose={() => setCode(null)} />
    </Page>
  );
}

const ROW = { display: 'flex', flexWrap: 'wrap', gap: '4px 24px', width: '100%', padding: '10px 0' } as const;
const SMALL = { display: 'block', color: 'var(--ink2)', fontSize: 13 } as const;
