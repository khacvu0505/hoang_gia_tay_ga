import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App as AntApp } from 'antd';
import { App } from './App';
import { LoginGate } from './auth/LoginGate';
import { CrashGuard } from './log/CrashGuard';
import { ThemeProvider } from './theme';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <AntApp>
        <LoginGate>
          <CrashGuard>
            <App />
          </CrashGuard>
        </LoginGate>
      </AntApp>
    </ThemeProvider>
  </StrictMode>,
);
