// One problem: what, where, for whom, and what was changed shortly before.
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, App, Button, Drawer, Grid } from 'antd';
import { CopyOutlined } from '@ant-design/icons';
import { PAGE_LABELS } from '../App';
import { GhostRows } from '../look/Waiting';
import { type Detail, forDev, KIND, loadProblem, time } from './log';

export const pageName = (key: string) => PAGE_LABELS.find((p) => p.key === key)?.label ?? key;

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 style={{ margin: '0 0 4px', fontSize: 15 }}>{title}</h3>
      {children}
    </section>
  );
}

export function ProblemDrawer({ code, onClose }: { code: string | null; onClose: () => void }) {
  const { message } = App.useApp();
  const wide = Grid.useBreakpoint().md ?? true;
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    let stale = false;
    setD(null);
    setErr(null);
    loadProblem(code).then(
      (x) => !stale && setD(x),
      (e: Error) => !stale && setErr(e.message),
    );
    return () => {
      stale = true;
    };
  }, [code]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(forDev(d!, pageName));
      message.success('Đã chép. Dán vào tin nhắn cho dev.');
    } catch {
      message.error('Trình duyệt không cho chép.');
    }
  }

  return (
    <Drawer
      open={code !== null}
      onClose={onClose}
      size={wide ? 720 : '100%'}
      title={d?.code ?? code}
      extra={
        <Button type="primary" icon={<CopyOutlined />} disabled={!d} onClick={() => void copy()}>
          Chép cho dev
        </Button>
      }
    >
      {err && <Alert type="error" showIcon title={err} />}
      {!d && !err && <GhostRows n={8} />}
      {d && (
        <div style={{ display: 'grid', gap: 20, overflowWrap: 'anywhere' }}>
          <div>
            <b style={{ fontSize: 16 }}>{d.text}</b>
            <div style={{ color: 'var(--ink2)' }}>
              {KIND[d.kind]}, {d.route}
            </div>
            <div style={{ color: 'var(--ink2)' }}>
              {d.count} lần, đầu tiên {time(d.first)}, mới nhất {time(d.last)}
            </div>
            {d.agent && <div style={{ color: 'var(--ink2)' }}>{d.agent}</div>}
          </div>
          <Part title="Thay đổi trong 30 phút trước đó">
            {d.changes.length === 0 && <div style={{ color: 'var(--ink2)' }}>Không ai sửa gì.</div>}
            {d.changes.map((c) => (
              <div key={c.id}>
                <span style={{ color: 'var(--ink2)' }}>{time(c.at)}</span> <b>{c.who}</b> {c.text}
              </div>
            ))}
          </Part>
          {d.stack.length > 0 && (
            <Part title="Vị trí trong code">
              <pre style={{ margin: 0, padding: 12, border: '1px solid var(--line)', borderRadius: 9, fontSize: 13, whiteSpace: 'pre-wrap' }}>{d.stack.join('\n')}</pre>
            </Part>
          )}
          <Part title={d.count > d.times.length ? `${d.times.length} lần gần nhất` : 'Các lần bị'}>
            {d.times.map((t) => (
              <div key={t.id}>
                <span style={{ color: 'var(--ink2)' }}>{time(t.at)}</span> <b>{t.who}</b> {[t.page && `trang ${pageName(t.page)}`, t.path, t.status && `mã ${t.status}`, t.ms !== null && `${t.ms} ms`].filter(Boolean).join(', ')}
              </div>
            ))}
          </Part>
        </div>
      )}
    </Drawer>
  );
}
