import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App as AntApp } from 'antd';
import { App, AppFrame } from './App';
import { LoginGate } from './auth/LoginGate';
import { CrashGuard } from './log/CrashGuard';
import { noKeyboard } from './look/screen';
import { ThemeProvider } from './theme';

noKeyboard();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <AntApp>
        <LoginGate waiting={<AppFrame />}>
          <CrashGuard>
            <App />
          </CrashGuard>
        </LoginGate>
      </AntApp>
    </ThemeProvider>
  </StrictMode>,
);
