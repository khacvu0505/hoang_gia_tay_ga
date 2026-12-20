// Light/dark theme. Default follows the device (prefers-color-scheme); the user can pin light or dark.
// The choice is saved in this browser.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ConfigProvider, theme as antTheme } from 'antd';
import viVN from 'antd/locale/vi_VN';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';

// Colors and font follow the company website (taygahoanggia.com): white, near-black ink, one red.
// See plans/2026-12-20-colors-and-fonts.md. Brand red stays on the logo only: in this app red means "error".
export const BRAND_RED = '#e20600';
const INK = '#14161b';
const SYSTEM_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
// Be Vietnam Pro has no fixed-width digits, so right-aligned table cells use SYSTEM_FONT with tabular digits (index.html).

// antd's automatic shading breaks for near-black / near-white main colors (it derives a DARK grey `colorPrimaryBg`
// for black), so the tints are set by hand from the website's greys.
const LIGHT_TOKENS = {
  colorPrimary: INK, // buttons and the selected menu item are near-black, like the website's
  colorPrimaryHover: '#33363d',
  colorPrimaryActive: '#000000',
  colorPrimaryBg: '#eceef2', // selected menu item, page-header tint
  colorPrimaryBgHover: '#e7e9ed',
  colorPrimaryBorder: '#d1d5db',
  colorPrimaryBorderHover: '#9aa1ab',
  colorPrimaryTextHover: '#33363d',
  colorPrimaryTextActive: '#000000',
  colorTextBase: INK,
  colorTextSecondary: '#5f6672',
  colorBgLayout: '#f4f5f7',
  colorBorderSecondary: '#e7e9ed',
};
// Dark: the main color flips to near-white. antd puts white text/ticks on the main color in a few components;
// those switch to the dark ink so they stay readable.
// The website has no dark mode; these darks come from its own dark ink (#14161b, #16181d, #1b1d22 in its artwork),
// so dark mode is a cool near-black instead of antd's neutral #000 / #141414.
// Chart palettes re-validated on #16181d (dataviz validate_palette.js): all checks pass.
const DARK_TOKENS = {
  colorBgLayout: '#0e0f12',
  colorBgContainer: '#16181d', // cards
  colorBgElevated: '#1b1d22', // dropdowns, modals, tooltips
  colorBorder: '#33363d',
  colorBorderSecondary: '#24272d',
  colorTextBase: '#f4f5f7',
  colorPrimary: '#f4f5f7', // the dark algorithm tones this down to ~#d2d3d5
  colorPrimaryHover: '#ffffff',
  colorPrimaryBg: '#2a2d33',
  colorPrimaryBgHover: '#33363d',
  colorPrimaryBorder: '#3a3d44',
  colorPrimaryBorderHover: '#5f6672',
  colorPrimaryTextHover: '#ffffff',
};
const DARK_COMPONENTS = {
  Button: { primaryColor: INK },
  Radio: { buttonSolidCheckedColor: INK },
  Checkbox: { colorWhite: INK },
  DatePicker: { colorTextLightSolid: INK },
  Steps: { colorTextLightSolid: INK },
};

export type ThemeMode = 'system' | 'light' | 'dark';
const KEY = 'hg.theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function readMode(): ThemeMode {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

type Ctx = { mode: ThemeMode; dark: boolean; setMode: (m: ThemeMode) => void };
const ThemeCtx = createContext<Ctx>({ mode: 'system', dark: false, setMode: () => {} });
export const useThemeMode = () => useContext(ThemeCtx);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readMode);
  const [systemDark, setSystemDark] = useState(() => media().matches);

  useEffect(() => {
    const m = media();
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);

  const dark = mode === 'dark' || (mode === 'system' && systemDark);
  useEffect(() => {
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }, [dark]);

  const ctx = useMemo<Ctx>(
    () => ({
      mode,
      dark,
      setMode: (m) => {
        if (m === 'system') localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, m);
        setModeState(m);
      },
    }),
    [mode, dark],
  );

  return (
    <ThemeCtx.Provider value={ctx}>
      <ConfigProvider
        locale={viVN}
        theme={{
          algorithm: dark ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm,
          token: { borderRadius: 8, fontFamily: `'Be Vietnam Pro', ${SYSTEM_FONT}`, ...(dark ? DARK_TOKENS : LIGHT_TOKENS) },
          components: dark ? DARK_COMPONENTS : undefined,
        }}
      >
        {children}
      </ConfigProvider>
    </ThemeCtx.Provider>
  );
}
