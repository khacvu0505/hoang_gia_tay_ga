// Shows the login page until someone is logged in, and again when the login ends (30 days, locked, new password).
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Divider, Form, Input, Typography } from 'antd';
import { LOGGED_OUT } from '../api';
import { enter, login, MeCtx, wantsLogin, type Me } from './auth';

/** Logged in: without ?dev=true in the address, a reload stays in. */
const dropDev = () => {
  if (wantsLogin(window.location.search)) window.history.replaceState(null, '', window.location.pathname + window.location.hash);
};

/** `waiting`: what stands there until it is known who this is. */
export function LoginGate({ waiting, children }: { waiting: ReactNode; children: ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined); // undefined = asking
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    enter(window.location.search).then(setMe, () => {
      setMe(null);
      setErr('Không kết nối được với hệ thống. Hãy thử tải lại trang.');
    });
    const out = () => setMe((m) => (m === undefined ? m : null)); // still asking: enter() decides
    window.addEventListener(LOGGED_OUT, out);
    return () => window.removeEventListener(LOGGED_OUT, out);
  }, []);

  if (me === undefined) return waiting;
  if (me === null) return <LoginPage problem={err} onDone={(m) => (dropDev(), setErr(null), setMe(m))} />;
  // key: another person starts with fresh pages, never with what the last one had open.
  return <MeCtx.Provider key={me.id} value={me}>{children}</MeCtx.Provider>;
}

/** Made by scripts/demo-reset.sh. Shown only by the local dev server (pnpm dev); the built web does not contain them. */
const DEMO_ACCOUNTS = import.meta.env.DEV
  ? [
      { label: 'Chủ công ty', login: 'admin', password: 'demo1234' },
      { label: 'Kế toán', login: 'ketoan', password: 'demo1234' },
    ]
  : [];

function LoginPage({ problem, onDone }: { problem: string | null; onDone: (me: Me) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(problem);

  async function send(v: { login: string; password: string }) {
    setBusy(true);
    setErr(null);
    try {
      onDone(await login(v));
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="hg-enter" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 16, boxSizing: 'border-box' }}>
      <Card style={{ width: '100%', maxWidth: 380 }}>
        <img src="/hoanggia-logo.webp" alt="Hoàng Gia" width={99} height={40} style={{ display: 'block', marginBottom: 16 }} />
        <Typography.Title level={3} style={{ marginTop: 0 }}>
          Đăng nhập
        </Typography.Title>
        {err && <Alert type="error" showIcon title={err} style={{ marginBottom: 16 }} />}
        <Form layout="vertical" requiredMark={false} onFinish={(v: { login: string; password: string }) => void send(v)}>
          <Form.Item name="login" label="Tên đăng nhập" rules={[{ required: true, whitespace: true, message: 'Nhập tên đăng nhập' }]}>
            <Input size="large" autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} />
          </Form.Item>
          <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: 'Nhập mật khẩu' }]}>
            <Input.Password size="large" autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" size="large" block htmlType="submit" loading={busy}>
            Đăng nhập
          </Button>
        </Form>
        <Typography.Paragraph type="secondary" style={{ margin: '16px 0 0' }}>
          Quên mật khẩu? Hãy hỏi chủ công ty để được đặt lại.
        </Typography.Paragraph>
        {DEMO_ACCOUNTS.length > 0 && (
          <>
            <Divider plain style={{ margin: '16px 0 12px' }}>
              Tài khoản dùng thử
            </Divider>
            {DEMO_ACCOUNTS.map(({ label, ...account }) => (
              <Button key={account.login} block disabled={busy} onClick={() => void send(account)} style={{ height: 'auto', padding: '8px 12px', marginBottom: 8 }}>
                <div>
                  <div>{label}</div>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {account.login} / {account.password}
                  </Typography.Text>
                </div>
              </Button>
            ))}
          </>
        )}
      </Card>
    </div>
  );
}
