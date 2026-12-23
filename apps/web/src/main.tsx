import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App as AntApp } from 'antd';
import { App } from './App';
import { LoginGate } from './auth/LoginGate';
import { ThemeProvider } from './theme';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <AntApp>
        <LoginGate>
          <App />
        </LoginGate>
      </AntApp>
    </ThemeProvider>
  </StrictMode>,
);
