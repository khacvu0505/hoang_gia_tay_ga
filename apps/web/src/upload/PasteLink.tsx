// Nhập chấm công: a Google Sheets link instead of a file. What comes back is a normal file, so all the steps after it are the same.
import { useEffect, useState } from 'react';
import { Alert, Button, Input, Space, Typography } from 'antd';
import { api, ApiError } from '../api';

/** base64 → the file, as if it was chosen from the computer. */
export const toFile = ({ name, data }: { name: string; data: string }) => new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name);

export function PasteLink({ disabled, onFile }: { disabled: boolean; onFile: (f: File) => void }) {
  const [account, setAccount] = useState<string | null>(null); // the email to share with; null = this server has no Google key
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; share: boolean } | null>(null);

  useEffect(() => {
    api<{ account: string | null }>('/uploads/from-link').then((r) => setAccount(r.account), () => setAccount(null)); // choosing a file still works
  }, []);
  if (!account) return null;

  async function read() {
    setBusy(true);
    setErr(null);
    try {
      onFile(toFile(await api('/uploads/from-link', { method: 'POST', json: { link } })));
    } catch (e) {
      setErr({ text: (e as Error).message, share: e instanceof ApiError && e.body.reason === 'not_shared' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 20 }}>
      <label htmlFor="sheet-link">Hoặc dán link Google Sheets</label>
      <form
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (link.trim() && !busy && !disabled) void read();
        }}
      >
        <Input id="sheet-link" size="large" inputMode="url" autoComplete="off" allowClear placeholder="https://docs.google.com/spreadsheets/…" style={{ flex: '1 1 260px' }} value={link} disabled={busy || disabled} onChange={(e) => { setLink(e.target.value); setErr(null); }} />
        <Button htmlType="submit" size="large" loading={busy} disabled={!link.trim() || disabled}>
          Đọc
        </Button>
      </form>
      {err && (
        <Alert
          type={err.share ? 'warning' : 'error'}
          showIcon
          style={{ marginTop: 12 }}
          title={err.text}
          description={err.share && (
            <Space orientation="vertical" size={4}>
              <span>Mở bảng đó trên Google, bấm Chia sẻ, thêm email dưới đây với quyền Người xem, rồi bấm Đọc lại:</span>
              <Typography.Text code copyable={{ icon: ['Sao chép', 'Đã chép'].map((t) => <span key={t} style={{ display: 'inline-block', padding: '15px 8px' }}>{t}</span>), tooltips: false }} style={{ wordBreak: 'break-all' }}>{account}</Typography.Text>
            </Space>
          )}
        />
      )}
    </div>
  );
}
