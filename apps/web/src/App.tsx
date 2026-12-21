import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Alert, Button, Dropdown, Grid, Layout, Menu, Space, Spin, Tag, theme, Tooltip, Typography } from 'antd';
import {
  AimOutlined,
  ApiOutlined,
  BellOutlined,
  CalendarOutlined,
  CloudUploadOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  FlagOutlined,
  HomeOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ShopOutlined,
  TeamOutlined,
  UserOutlined,
  DesktopOutlined,
  ExclamationCircleOutlined,
  FieldTimeOutlined,
  MoonOutlined,
  SearchOutlined,
  SunOutlined,
} from '@ant-design/icons';

// Each page is its own chunk, loaded the first time it is opened.
const OverviewPage = lazy(() => import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const KpiTargetsPage = lazy(() => import('./pages/KpiTargetsPage').then((m) => ({ default: m.KpiTargetsPage })));
const SalesPage = lazy(() => import('./pages/SalesPage').then((m) => ({ default: m.SalesPage })));
const UploadPage = lazy(() => import('./pages/UploadPage').then((m) => ({ default: m.UploadPage })));
const ErrorsPage = lazy(() => import('./pages/ErrorsPage').then((m) => ({ default: m.ErrorsPage })));
const RulesPage = lazy(() => import('./pages/RulesPage').then((m) => ({ default: m.RulesPage })));
const ClosuresPage = lazy(() => import('./pages/ClosuresPage').then((m) => ({ default: m.ClosuresPage })));
import { BRAND_RED, useThemeMode, type ThemeMode } from './theme';
import type { SearchPick } from './search/SearchPalette';
import { OpenStaffCtx } from './search/staffLink';

// Loaded the first time they are opened, so they stay out of the first download.
const SearchPalette = lazy(() => import('./search/SearchPalette').then((m) => ({ default: m.SearchPalette })));
const StaffHistoryDrawer = lazy(() => import('./search/StaffHistoryDrawer').then((m) => ({ default: m.StaffHistoryDrawer })));

// Pages live in the URL hash (#/upload): a refresh keeps the page and no router is needed.
const PAGE_KEYS = ['overview', 'attendance', 'sales', 'upload', 'errors', 'rules', 'closures', 'kpi-targets'] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

// Modules from the design doc. Built ones open a page; the rest are shown greyed with "Sắp có" so the roadmap is visible.
const soon = (key: string, icon: ReactNode, label: string) => ({
  key,
  icon,
  disabled: true,
  label: (
    <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      {/* A long name gets "…" instead of pushing the tag out of the sidebar. */}
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
      <Tag style={{ marginInlineEnd: 0, fontSize: 12, lineHeight: '16px', flex: 'none' }}>Sắp có</Tag>
    </span>
  ),
});
const MENU = [
  { key: 'overview', icon: <HomeOutlined />, label: 'Tổng quan' },
  { type: 'group' as const, label: 'Vận hành', children: [
    { key: 'attendance', icon: <TeamOutlined />, label: 'Chấm công' },
    { key: 'sales', icon: <ShopOutlined />, label: 'Kinh doanh' },
    soon('branch-reports', <FileTextOutlined />, 'Báo cáo chi nhánh'),
    soon('issues', <FlagOutlined />, 'Vấn đề'),
  ] },
  { type: 'group' as const, label: 'Dữ liệu', children: [
    { key: 'upload', icon: <CloudUploadOutlined />, label: 'Tải file lên' },
    { key: 'errors', icon: <ExclamationCircleOutlined />, label: 'Lỗi dữ liệu' },
    soon('sources', <ApiOutlined />, 'Kết nối phần mềm'),
    soon('catalog', <DatabaseOutlined />, 'Chi nhánh, nhân sự'),
  ] },
  { type: 'group' as const, label: 'Thiết lập', children: [
    { key: 'rules', icon: <FieldTimeOutlined />, label: 'Quy tắc chấm công' },
    { key: 'closures', icon: <CalendarOutlined />, label: 'Lịch nghỉ chi nhánh' },
    { key: 'kpi-targets', icon: <AimOutlined />, label: 'Chỉ tiêu KPI' },
    soon('notifications', <BellOutlined />, 'Thông báo'),
    soon('users', <UserOutlined />, 'Người dùng'),
  ] },
];
// When folded, group titles would waste rows: show the items only.
const MENU_FOLDED = MENU.flatMap((m) => ('children' in m && m.children ? m.children : [m]));

const SIDER_KEY = 'hg.sider.folded';

function readHash(): PageKey {
  const k = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (k === 'dashboard') return 'attendance'; // old links (before the company overview existed)
  return (PAGE_KEYS as readonly string[]).includes(k) ? (k as PageKey) : 'overview';
}
export const go = (k: PageKey, query = '') => (window.location.hash = `/${k}${query ? `?${query}` : ''}`);

const PAGE_LABELS: { key: PageKey; label: string }[] = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'attendance', label: 'Chấm công' },
  { key: 'sales', label: 'Kinh doanh' },
  { key: 'upload', label: 'Tải file lên' },
  { key: 'errors', label: 'Lỗi dữ liệu' },
  { key: 'rules', label: 'Quy tắc chấm công' },
  { key: 'closures', label: 'Lịch nghỉ chi nhánh' },
  { key: 'kpi-targets', label: 'Chỉ tiêu KPI' },
];
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform);

// The "HG" square in the sidebar's top-left corner.
function LogoMark({ bg }: { bg: string }) {
  return (
    <span
      aria-hidden
      style={{
        display: 'grid',
        placeItems: 'center',
        width: 32,
        height: 32,
        flex: 'none',
        borderRadius: 8,
        background: bg,
        color: '#fff',
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: 0.3,
      }}
    >
      HG
    </span>
  );
}

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: ReactNode }[] = [
  { value: 'light', label: 'Sáng', icon: <SunOutlined /> },
  { value: 'dark', label: 'Tối', icon: <MoonOutlined /> },
  { value: 'system', label: 'Theo thiết bị', icon: <DesktopOutlined /> },
];

export function App() {
  const [page, setPage] = useState<PageKey>(readHash);
  const { mode, setMode } = useThemeMode();
  const { token } = theme.useToken();
  const wide = Grid.useBreakpoint().lg ?? true; // below lg the sidebar folds into a menu button

  // Wide screens: the user folds the sidebar to icons (remembered). Phones: it hides and opens from a menu button.
  const [folded, setFolded] = useState(() => localStorage.getItem(SIDER_KEY) === '1');
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);
  const siderCollapsed = wide ? folded : !phoneMenuOpen;
  const onCollapse = (c: boolean) => {
    if (!wide) return setPhoneMenuOpen(!c);
    setFolded(c);
    localStorage.setItem(SIDER_KEY, c ? '1' : '0');
  };
  // Wide screens: the fold button sits in the logo row and only shows while the sidebar is hovered or the button has focus.
  const [siderHover, setSiderHover] = useState(false);
  const [toggleFocus, setToggleFocus] = useState(false);
  const foldKey = IS_MAC ? '⌘ B' : 'Ctrl B';
  const themeNow = THEME_OPTIONS.find((o) => o.value === mode) ?? THEME_OPTIONS[2];

  const [searchOpen, setSearchOpen] = useState(false);
  const [staffId, setStaffId] = useState<number | null>(null);
  const [searchUsed, setSearchUsed] = useState(false); // mount once, then keep (so closing animates)
  const [drawerUsed, setDrawerUsed] = useState(false);
  useEffect(() => {
    if (searchOpen) setSearchUsed(true);
  }, [searchOpen]);
  useEffect(() => {
    if (staffId !== null) setDrawerUsed(true);
  }, [staffId]);

  useEffect(() => {
    const on = () => setPage(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  // ⌘K (Mac) / Ctrl+K (others) opens search from anywhere.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // ⌘B (Mac) / Ctrl+B (others) folds or opens the sidebar on wide screens. Ignored while typing.
  useEffect(() => {
    if (!wide) return;
    const on = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'b') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      e.preventDefault();
      setFolded((f) => {
        localStorage.setItem(SIDER_KEY, f ? '0' : '1');
        return !f;
      });
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [wide]);

  const onPick = (p: SearchPick) => {
    if (p.kind === 'page') go(p.key as PageKey);
    else if (p.kind === 'staff') setStaffId(p.id);
    else go('attendance', `branch=${p.id}`);
  };

  return (
    <OpenStaffCtx.Provider value={setStaffId}>
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider
        width={260}
        collapsible
        // Wide screens use our own labelled button at the bottom; phones keep antd's menu button in the header.
        trigger={wide ? null : undefined}
        collapsed={siderCollapsed}
        onCollapse={onCollapse}
        collapsedWidth={wide ? 64 : 0}
        theme="light" // colors come from the page theme (light or dark); antd's own dark sider adds a blue trigger bar
        zeroWidthTriggerStyle={{ top: 8, insetInlineEnd: -52 }} // sits inside the 56px header on phones
        style={{
          background: token.colorBgContainer,
          borderRight: wide || phoneMenuOpen ? `1px solid ${token.colorBorderSecondary}` : 'none',
          ...(wide ? { position: 'sticky', top: 0, height: '100vh' } : { position: 'fixed', zIndex: 100, height: '100vh' }),
        }}
      >
        <div
          style={{ display: 'flex', flexDirection: 'column', height: '100%' }}
          onMouseEnter={() => setSiderHover(true)}
          onMouseLeave={() => setSiderHover(false)}
        >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: siderCollapsed ? '16px 0' : '16px 12px 16px 20px',
            justifyContent: siderCollapsed ? 'center' : 'flex-start',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            flex: 'none',
          }}
        >
          {siderCollapsed && wide ? (
            // Folded: the logo doubles as the "open menu" button; on hover it turns into the open icon.
            <Tooltip title={`Mở rộng menu · ${foldKey}`} placement="right">
              <Button
                type="text"
                aria-label="Mở rộng menu"
                onClick={() => onCollapse(false)}
                style={{ width: 32, height: 32, padding: 0, borderRadius: 8 }}
                icon={
                  siderHover ? (
                    <MenuUnfoldOutlined style={{ fontSize: 16, color: token.colorTextSecondary }} />
                  ) : (
                    <LogoMark bg={BRAND_RED} />
                  )
                }
              />
            </Tooltip>
          ) : siderCollapsed ? (
            <LogoMark bg={BRAND_RED} />
          ) : null}
          {!siderCollapsed && (
            // Open: the company's own logo (a copy in public/, not loaded from their site), with the app name under it.
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
              <img src="/hoanggia-logo.webp" alt="Hoàng Gia" width={74} height={30} style={{ display: 'block' }} />
              <span style={{ fontSize: 12, lineHeight: 1.25, color: token.colorTextSecondary }}>Báo cáo quản trị</span>
            </span>
          )}
          {!siderCollapsed && wide && (
            <Tooltip title={`Thu gọn menu · ${foldKey}`} placement="right">
              <Button
                type="text"
                size="small"
                aria-label="Thu gọn menu"
                icon={<MenuFoldOutlined />}
                onClick={() => {
                  setToggleFocus(false); // the button unmounts on fold, so its blur may never fire
                  onCollapse(true);
                }}
                onFocus={() => setToggleFocus(true)}
                onBlur={() => setToggleFocus(false)}
                style={{
                  flex: 'none',
                  color: token.colorTextSecondary,
                  // Stays in the layout (no jump) and stays reachable by Tab; only its visibility changes.
                  opacity: siderHover || toggleFocus ? 1 : 0,
                  transition: `opacity ${token.motionDurationMid}`,
                }}
              />
            </Tooltip>
          )}
        </div>
        <Menu
          mode="inline"
          selectedKeys={[page]}
          items={siderCollapsed && wide ? MENU_FOLDED : MENU}
          onClick={(e) => {
            go(e.key as PageKey);
            if (!wide) setPhoneMenuOpen(false);
          }}
          style={{ borderInlineEnd: 'none', background: 'transparent', flex: 1, overflowY: 'auto' }}
        />
        </div>
      </Layout.Sider>
      {!wide && phoneMenuOpen && (
        // Tap outside the open menu to close it.
        <div
          onClick={() => setPhoneMenuOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 99, background: token.colorBgMask }}
        />
      )}
      <Layout>
        <Layout.Header
          style={{
            background: token.colorBgContainer,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
            padding: wide ? '0 24px' : '0 16px 0 64px', // room for the menu button on phones
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            height: 56,
          }}
        >
          {wide ? (
            <Button
              icon={<SearchOutlined />}
              onClick={() => setSearchOpen(true)}
              style={{ width: 340, justifyContent: 'flex-start', color: token.colorTextSecondary }}
            >
              <span style={{ flex: 1, textAlign: 'left' }}>Tìm nhân viên, chi nhánh, trang…</span>
              <Typography.Text keyboard style={{ fontSize: 12 }}>{IS_MAC ? '⌘ K' : 'Ctrl K'}</Typography.Text>
            </Button>
          ) : (
            <span />
          )}
          <Space size={4}>
            {!wide && <Button type="text" icon={<SearchOutlined />} aria-label="Tìm kiếm" onClick={() => setSearchOpen(true)} />}
            <Dropdown
              trigger={['click']}
              menu={{
                selectable: true,
                selectedKeys: [mode],
                items: THEME_OPTIONS.map((o) => ({ key: o.value, icon: o.icon, label: o.label })),
                onClick: (e) => setMode(e.key as ThemeMode),
              }}
            >
              {/* A native title, not a Tooltip: a Tooltip would cover the open menu. */}
              <Button type="text" icon={themeNow.icon} title={`Giao diện: ${themeNow.label}`} aria-label={`Giao diện: ${themeNow.label}`} />
            </Dropdown>
          </Space>
        </Layout.Header>
        <Alert banner type="warning" title="Dữ liệu mẫu — không phải số thật" />
        <Layout.Content style={{ padding: wide ? 24 : 12, maxWidth: 1360, width: '100%', margin: '0 auto' }}>
          <Suspense fallback={<Spin style={{ display: 'block', margin: '80px auto' }} />}>
            {page === 'overview' && <OverviewPage />}
            {page === 'attendance' && <DashboardPage />}
            {page === 'sales' && <SalesPage />}
            {page === 'kpi-targets' && <KpiTargetsPage />}
            {page === 'upload' && <UploadPage />}
            {page === 'errors' && <ErrorsPage />}
            {page === 'rules' && <RulesPage />}
            {page === 'closures' && <ClosuresPage />}
          </Suspense>
        </Layout.Content>
        {/* One boundary each: if they shared one, the drawer's first load would hide the closing search box
            mid-animation, and its invisible layer would stay on top and block every click. */}
        <Suspense fallback={null}>
          {searchUsed && <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} onPick={onPick} pages={PAGE_LABELS} />}
        </Suspense>
        <Suspense fallback={null}>
          {drawerUsed && <StaffHistoryDrawer staffId={staffId} onClose={() => setStaffId(null)} />}
        </Suspense>
      </Layout>
    </Layout>
    </OpenStaffCtx.Provider>
  );
}
