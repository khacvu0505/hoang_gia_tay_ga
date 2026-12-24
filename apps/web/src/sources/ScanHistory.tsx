// Lịch sử quét ảnh: did the photos come in, each day, and if not, why. "Quét ngay" does the same as the clock, at once.
import { useState } from 'react';
import { App, Button, theme } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { api } from '../api';
import { ledgerChanged } from '../todo';
import { type Problem, type Scan, scanReasons, scanResult, scanTime } from './scans';

const SHOWN = 6;

/** Owner only, like the call itself. `after` runs when it is done, also when it failed. */
export function useScan(after?: () => unknown): { busy: boolean; scan: () => Promise<void> } {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  async function scan() {
    setBusy(true);
    try {
      const r = await api<{ added: number; problems: Problem[] }>('/photos/scan', { method: 'POST' });
      // "Không có ảnh mới" next to a folder that could not be read would hide the real reason.
      if (r.added) message.success(`Nhận thêm ${r.added} ảnh mới.`);
      else if (r.problems.length === 1) message.warning(`${r.problems[0].branch}: ${r.problems[0].why}`);
      else if (r.problems.length) message.warning(`Không nhận được ảnh mới, có ${r.problems.length} chỗ cần xem lại.`);
      else message.success('Không có ảnh mới.');
    } catch (e) {
      message.error((e as Error).message);
    }
    ledgerChanged(); // the warning line looks again too
    await after?.();
    setBusy(false);
  }
  return { busy, scan };
}

export function ScanHistory({ scans, ready, reload }: { scans: Scan[]; ready: boolean; reload: () => Promise<void> }) {
  const { token } = theme.useToken();
  const { busy, scan } = useScan(reload);
  const [all, setAll] = useState(false);
  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>Lịch sử quét ảnh</h3>
        <Button type="primary" icon={<ReloadOutlined />} loading={busy} disabled={!ready} onClick={() => void scan()}>
          Quét ngay
        </Button>
      </div>
      <div style={{ color: 'var(--ink2)', margin: '4px 0 8px' }}>Tự quét lúc 00:30 và 7:00 mỗi ngày. Bị lỗi thì tự thử lại 1 lần.</div>
      {scans.length === 0 && <div>Chưa có lần quét nào.</div>}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {(all ? scans : scans.slice(0, SHOWN)).map((s) => {
          const { state, text } = scanResult(s);
          const reasons = scanReasons(s);
          return (
            <li key={`${s.at}${s.missed}`} style={{ padding: '8px 0', borderTop: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0 16px', flexWrap: 'wrap' }}>
                <b style={{ color: state === 'error' ? token.colorErrorText : undefined }}>
                  {state === 'error' ? '✕' : '✓'} {text}
                </b>
                <span style={{ color: 'var(--ink2)' }}>{scanTime(s)}</span>
              </div>
              {reasons.length > 0 && (
                <div style={{ color: 'var(--ink2)', overflowWrap: 'anywhere', maxHeight: 160, overflowY: 'auto' }}>
                  {reasons.map((r) => (
                    <div key={r}>{r}</div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!all && scans.length > SHOWN && <a onClick={() => setAll(true)}>Xem đủ 14 ngày</a>}
    </section>
  );
}
