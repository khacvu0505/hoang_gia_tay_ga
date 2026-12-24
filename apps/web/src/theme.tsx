// Light/dark theme. Dark unless this person chose light; the choice is saved in this browser.
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ConfigProvider, theme as antTheme, type ThemeConfig } from 'antd';
import viVN from 'antd/locale/vi_VN';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource-variable/saira/standard.css';
import './look/look.css';
import { Loading } from './look/Look';
import { still } from './look/motion';

// The same colours as the variables in look/look.css, for the antd parts. Brand red stays on the logo only.
const SYSTEM_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const DARK = { bg: '#0a1113', card: '#121c1e', up: '#1a2629', line: 'rgba(255,255,255,0.08)', line2: 'rgba(255,255,255,0.17)', ink: '#eef4f3', ink2: '#a9b8b8', ink3: '#829495', acc: '#ffa25c', accUp: '#ffb27a', onAcc: '#1d0f06', good: '#5cc795', bad: '#ff7f76', care: '#dcb85a', calm: '#8fa6aa', shade: 'rgba(3,7,8,0.66)' };
const LIGHT: typeof DARK = { bg: '#eef2f1', card: '#ffffff', up: '#ffffff', line: 'rgba(12,34,36,0.1)', line2: 'rgba(12,34,36,0.24)', ink: '#122022', ink2: '#435659', ink3: '#5a6c6f', acc: '#b8430f', accUp: '#c9501a', onAcc: '#ffffff', good: '#0f7349', bad: '#c02c2c', care: '#836000', calm: '#4d6367', shade: 'rgba(18,32,34,0.42)' };

/** A click beside a window must not throw away what was typed in it. Huỷ, × and Esc still close it. */
const KEEP_OPEN = { mask: { closable: false } };

function antdTheme(dark: boolean, phone = false): ThemeConfig {
  const c = dark ? DARK : LIGHT;
  const chosen = dark ? '#1a2629' : '#e9efee';
  const main = { colorPrimary: c.acc, colorPrimaryHover: c.accUp, colorPrimaryActive: c.acc };
  return {
    algorithm: dark ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm,
    token: {
      motion: !still(),
      ...(phone ? { controlHeight: 44, controlHeightSM: 44, controlHeightLG: 48 } : { controlHeight: 36 }),
      borderRadius: 9,
      borderRadiusLG: 14,
      fontFamily: `'Be Vietnam Pro', ${SYSTEM_FONT}`,
      ...main,
      colorPrimaryBg: chosen,
      colorPrimaryBgHover: chosen,
      colorPrimaryBorder: c.line2,
      colorPrimaryText: c.acc,
      colorPrimaryTextHover: c.accUp,
      colorPrimaryTextActive: c.acc,
      colorLink: c.acc,
      colorLinkHover: c.accUp,
      colorLinkActive: c.acc,
      colorSuccess: c.good,
      colorError: c.bad,
      colorWarning: c.care,
      colorInfo: c.calm,
      colorTextBase: c.ink,
      colorText: c.ink,
      colorTextSecondary: c.ink2,
      colorTextTertiary: c.ink3,
      colorTextDescription: c.ink2,
      colorTextPlaceholder: c.ink3,
      colorTextLightSolid: dark ? '#0a1113' : '#ffffff',
      colorBgLayout: c.bg,
      colorBgContainer: c.card,
      colorBgElevated: c.up,
      colorBgMask: c.shade,
      colorBgSpotlight: dark ? '#dfe8e7' : '#122022', // small black tips
      colorBorder: c.line2,
      colorBorderSecondary: c.line,
      colorSplit: c.line,
      controlItemBgActive: chosen,
      controlItemBgActiveHover: chosen,
    },
    components: {
      Button: { ...main, primaryColor: c.onAcc, primaryShadow: 'none', defaultShadow: 'none', dangerShadow: 'none' },
      DatePicker: { cellHeight: phone ? 34 : 26 },
      Drawer: { motionDurationSlow: '0.28s', colorBgElevated: c.bg },
      Table: { headerBg: 'transparent', headerColor: c.ink2, headerSplitColor: 'transparent', rowHoverBg: chosen, headerSortActiveBg: 'transparent', headerSortHoverBg: chosen, bodySortBg: 'transparent' },
      Card: { headerBg: 'transparent' },
      Tabs: { inkBarColor: c.acc, itemSelectedColor: c.ink, itemHoverColor: c.ink },
      Segmented: { itemSelectedBg: chosen, trackBg: c.card },
    },
  };
}

const PHONE = window.matchMedia('(max-width: 767px)');
const onPhone = (changed: () => void) => {
  PHONE.addEventListener('change', changed);
  return () => PHONE.removeEventListener('change', changed);
};

export type ThemeMode = 'light' | 'dark';
const KEY = 'hg.theme';
const readMode = (): ThemeMode => (localStorage.getItem(KEY) === 'light' ? 'light' : 'dark');

type Ctx = { dark: boolean; toggle: () => void };
const ThemeCtx = createContext<Ctx>({ dark: true, toggle: () => {} });
export const useThemeMode = () => useContext(ThemeCtx);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(readMode);
  const dark = mode === 'dark';
  useEffect(() => {
    document.documentElement.dataset.m = mode;
    document.documentElement.style.colorScheme = mode;
  }, [mode]);

  const ctx = useMemo<Ctx>(
    () => ({
      dark,
      toggle: () => {
        const next = dark ? 'light' : 'dark';
        localStorage.setItem(KEY, next);
        setMode(next);
      },
    }),
    [dark],
  );
  const phone = useSyncExternalStore(onPhone, () => PHONE.matches);
  const theme = useMemo(() => antdTheme(dark, phone), [dark, phone]);

  return (
    <ThemeCtx.Provider value={ctx}>
      <ConfigProvider locale={viVN} theme={theme} spin={{ indicator: <Loading small /> }} modal={KEEP_OPEN}>
        {children}
      </ConfigProvider>
    </ThemeCtx.Provider>
  );
}
