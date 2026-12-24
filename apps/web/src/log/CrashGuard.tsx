// A page that crashes shows a code to pass on instead of a white screen; the rest of the app stays.
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from 'antd';
import { openPage } from '../api';
import { reportCrash } from './log';

/** The page's file did not arrive: bad network, or a new version was put online. Nothing to repair in the code. */
const NOT_LOADED = /dynamically imported module|importing a module script|unable to preload/i;

type State = { failed: boolean; loaded: boolean; code: string | null };

export class CrashGuard extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false, loaded: true, code: null };

  static getDerivedStateFromError(e: unknown): Partial<State> {
    return { failed: true, loaded: !NOT_LOADED.test(e instanceof Error ? e.message : '') };
  }

  componentDidCatch(e: unknown, info: ErrorInfo) {
    const { name, message, stack } = e instanceof Error ? e : { name: '', message: String(e), stack: '' };
    if (NOT_LOADED.test(message)) return;
    reportCrash({ text: `${name}: ${message}`.slice(0, 500), stack: `${(stack ?? '').slice(0, 3000)}\n${(info.componentStack ?? '').slice(0, 2000)}`, page: openPage() }).then(
      ({ code }) => this.setState({ code }),
      () => {}, // no network: the page still says what to do
    );
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { loaded, code } = this.state;
    return (
      <div className="hg-page" role="alert" style={{ padding: '32px 0' }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>{loaded ? 'Trang này đang bị lỗi' : 'Chưa tải được trang này'}</h1>
        <p style={{ margin: '8px 0 16px' }}>
          Hãy tải lại trang.
          {code && (
            <>
              {' '}
              Nếu vẫn lỗi, gửi mã <b>{code}</b> cho kỹ thuật.
            </>
          )}
        </p>
        <Button type="primary" onClick={() => window.location.reload()}>
          Tải lại trang
        </Button>
      </div>
    );
  }
}
