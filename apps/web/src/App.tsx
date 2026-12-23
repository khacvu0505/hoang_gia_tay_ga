import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Alert, Button, Dropdown, Grid, Layout, Menu, Space, Spin, Tag, theme, Tooltip, Typography, type MenuProps } from 'antd';
import {
  AimOutlined,
  AuditOutlined,
  ApiOutlined,
  BellOutlined,
  CalendarOutlined,
  CloudUploadOutlined,
  ContactsOutlined,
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
const CustomersPage = lazy(() => import('./pages/CustomersPage').then((m) => ({ default: m.CustomersPage })));
const LedgerPage = lazy(() => import('./pages/LedgerPage').then((m) => ({ default: m.LedgerPage })));
const SalesPage = lazy(() => import('./pages/SalesPage').then((m) => ({ default: m.SalesPage })));
const UploadPage = lazy(() => import('./pages/UploadPage').then((m) => ({ default: m.UploadPage })));
const ErrorsPage = lazy(() => import('./pages/ErrorsPage').then((m) => ({ default: m.ErrorsPage })));
const RulesPage = lazy(() => import('./pages/RulesPage').then((m) => ({ default: m.RulesPage })));
const CatalogPage = lazy(() => import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const SourcesPage = lazy(() => import('./pages/SourcesPage').then((m) => ({ default: m.SourcesPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const ClosuresPage = lazy(() => import('./pages/ClosuresPage').then((m) => ({ default: m.ClosuresPage })));
import { AccountMenu } from './auth/AccountMenu';
import { MANAGER_PAGES, mayOpen, useMe, type Role } from './auth/auth';
import { BRAND_RED, useThemeMode, type ThemeMode } from './theme';
import type { SearchPick } from './search/SearchPalette';
import { OpenStaffCtx } from './search/staffLink';
import { useLedgerCount, useTodoCount } from './todo';

// Loaded the first time they are opened, so they stay out of the first download.
const SearchPalette = lazy(() => import('./search/SearchPalette').then((m) => ({ default: m.SearchPalette })));
const StaffHistoryDrawer = lazy(() => import('./search/StaffHistoryDrawer').then((m) => ({ default: m.StaffHistoryDrawer })));

// Pages live in the URL hash (#/upload): a refresh keeps the page and no router is needed.
const PAGE_KEYS = ['overview', 'attendance', 'sales', 'customers', 'upload', 'errors', 'ledger', 'sources', 'catalog', 'rules', 'closures', 'kpi-targets', 'users', 'notifications'] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

const withCount = (label: string, n: number) => (
  <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
    {label}
    <Tag color="red" style={{ marginInlineEnd: 0, fontSize: 12, lineHeight: '16px', flex: 'none' }}>{n}</Tag>
  </span>
);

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
type MenuItems = NonNullable<MenuProps['items']>;
const errorsItem = (todo: number) => ({ key: 'errors', icon: <ExclamationCircleOutlined />, label: todo > 0 ? withCount('Cần xử lý', todo) : 'Cần xử lý' });
type Ledger = ReturnType<typeof useLedgerCount>;
/** Only once photos have been read; before that there is nothing to approve. */
const ledgerItem = ({ todo, any }: Ledger): MenuItems => (any ? [{ key: 'ledger', icon: <AuditOutlined />, label: todo > 0 ? withCount('Duyệt sổ thu', todo) : 'Duyệt sổ thu' }] : []);
/** A trưởng cửa hàng: a few items, no groups, nothing greyed. Order = MANAGER_PAGES. */
const managerMenu = (todo: number, ledger: Ledger): MenuItems => [
  { key: 'upload', icon: <CloudUploadOutlined />, label: 'Nhập chấm công' },
  errorsItem(todo),
  ...ledgerItem(ledger),
  { key: 'attendance', icon: <TeamOutlined />, label: 'Chấm công' },
];
const menu = (role: Role, todo: number, ledger: Ledger): MenuItems => role === 'manager' ? managerMenu(todo, ledger) : [
  { key: 'overview', icon: <HomeOutlined />, label: 'Tổng quan' },
  { type: 'group' as const, label: 'Vận hành', children: [
    { key: 'attendance', icon: <TeamOutlined />, label: 'Chấm công' },
    { key: 'sales', icon: <ShopOutlined />, label: 'Kinh doanh' },
    { key: 'customers', icon: <ContactsOutlined />, label: 'Khách hàng' },
    soon('branch-reports', <FileTextOutlined />, 'Báo cáo chi nhánh'),
    soon('issues', <FlagOutlined />, 'Vấn đề'),
  ] },
  { type: 'group' as const, label: 'Dữ liệu', children: [
    { key: 'upload', icon: <CloudUploadOutlined />, label: 'Nhập chấm công' },
    errorsItem(todo),
    ...ledgerItem(ledger),
    { key: 'catalog', icon: <DatabaseOutlined />, label: 'Chi nhánh, nhân sự' },
  ] },
  { type: 'group' as const, label: 'Thiết lập', children: [
    { key: 'rules', icon: <FieldTimeOutlined />, label: 'Quy tắc chấm công' },
    { key: 'closures', icon: <CalendarOutlined />, label: 'Lịch nghỉ chi nhánh' },
    { key: 'kpi-targets', icon: <AimOutlined />, label: 'Chỉ tiêu KPI' },
    { key: 'sources', icon: <ApiOutlined />, label: 'Kết nối phần mềm' },
    { key: 'users', icon: <UserOutlined />, label: 'Người dùng' },
    { key: 'notifications', icon: <BellOutlined />, label: 'Thông báo' },
  ] },
];
// When folded, group titles would waste rows: show the items only.
const menuFolded = (role: Role, todo: number, ledger: Ledger): MenuItems => menu(role, todo, ledger).flatMap((m): MenuItems => (m && 'children' in m && m.children ? m.children : [m]));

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
  { key: 'customers', label: 'Khách hàng' },
  { key: 'upload', label: 'Nhập chấm công' },
  { key: 'errors', label: 'Cần xử lý' },
  { key: 'ledger', label: 'Duyệt sổ thu' },
  { key: 'catalog', label: 'Chi nhánh, nhân sự' },
  { key: 'rules', label: 'Quy tắc chấm công' },
  { key: 'closures', label: 'Lịch nghỉ chi nhánh' },
  { key: 'kpi-targets', label: 'Chỉ tiêu KPI' },
  { key: 'sources', label: 'Kết nối phần mềm' },
  { key: 'users', label: 'Người dùng' },
  { key: 'notifications', label: 'Thông báo' },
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
  const me = useMe();
  const [asked, setPage] = useState<PageKey>(readHash);
  // A page this person may not open (an old link, or just the start page) becomes their first page.
  const page = mayOpen(me.role, asked) ? asked : (MANAGER_PAGES[0] as PageKey);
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
  const foldKey = IS_MAC ? '⌘ B' : 'Ctrl B';
  // Always visible, open or folded: a button that only shows on hover was not found. In the sidebar, not the header,
  // because the header scrolls away with the page.
  const foldButton = wide && (
    <Tooltip title={`${folded ? 'Mở rộng' : 'Thu gọn'} menu · ${foldKey}`} placement="right">
      <Button
        type="text"
        aria-label={folded ? 'Mở rộng menu' : 'Thu gọn menu'}
        aria-expanded={!folded}
        icon={folded ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
        onClick={() => onCollapse(!folded)}
        style={{ flex: 'none', color: token.colorTextSecondary }}
      />
    </Tooltip>
  );
  const themeNow = THEME_OPTIONS.find((o) => o.value === mode) ?? THEME_OPTIONS[2];

  const [searchOpen, setSearchOpen] = useState(false);
  const todo = useTodoCount();
  const ledger = useLedgerCount();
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
        // Wide screens use our own button next to (folded: under) the logo; phones keep antd's menu button in the header.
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
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: siderCollapsed ? 'column' : 'row',
            alignItems: 'center',
            gap: siderCollapsed ? 8 : 10,
            padding: siderCollapsed ? '16px 0 4px' : '16px 12px 16px 20px',
            justifyContent: siderCollapsed ? 'center' : 'flex-start',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            flex: 'none',
          }}
        >
          {siderCollapsed && <LogoMark bg={BRAND_RED} />}
          {!siderCollapsed && (
            // Open: the company's own logo (a copy in public/, not loaded from their site), with the app name under it.
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
              <img src="/hoanggia-logo.webp" alt="Hoàng Gia" width={74} height={30} style={{ display: 'block' }} />
              <span style={{ fontSize: 12, lineHeight: 1.25, color: token.colorTextSecondary }}>Báo cáo quản trị</span>
            </span>
          )}
          {foldButton}
        </div>
        <Menu
          mode="inline"
          selectedKeys={[page]}
          items={siderCollapsed && wide ? menuFolded(me.role, todo, ledger) : menu(me.role, todo, ledger)}
          onClick={(e) => {
            go(e.key as PageKey);
            if (!wide) setPhoneMenuOpen(false);
          }}
          style={{ borderInlineEnd: 'none', background: 'transparent', flex: 1, overflowY: 'auto', scrollbarWidth: siderCollapsed ? 'none' : 'thin' }} // a scrollbar would push the folded icons off centre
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
            <AccountMenu showName={wide} />
          </Space>
        </Layout.Header>
        <Alert banner type="warning" title="Dữ liệu mẫu — không phải số thật" />
        <Layout.Content style={{ padding: wide ? 24 : 12, maxWidth: 1360, width: '100%', margin: '0 auto' }}>
          <Suspense fallback={<Spin style={{ display: 'block', margin: '80px auto' }} />}>
            {page === 'overview' && <OverviewPage />}
            {page === 'attendance' && <DashboardPage />}
            {page === 'sales' && <SalesPage />}
            {page === 'customers' && <CustomersPage />}
            {page === 'kpi-targets' && <KpiTargetsPage />}
            {page === 'upload' && <UploadPage />}
            {page === 'errors' && <ErrorsPage />}
            {page === 'ledger' && <LedgerPage />}
            {page === 'sources' && <SourcesPage />}
            {page === 'catalog' && <CatalogPage />}
            {page === 'rules' && <RulesPage />}
            {page === 'closures' && <ClosuresPage />}
            {page === 'users' && <UsersPage />}
            {page === 'notifications' && <NotificationsPage />}
          </Suspense>
        </Layout.Content>
        {/* One boundary each: if they shared one, the drawer's first load would hide the closing search box
            mid-animation, and its invisible layer would stay on top and block every click. */}
        <Suspense fallback={null}>
          {searchUsed && <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} onPick={onPick} pages={PAGE_LABELS.filter((p) => mayOpen(me.role, p.key) && (p.key !== 'ledger' || ledger.any))} />}
        </Suspense>
        <Suspense fallback={null}>
          {drawerUsed && <StaffHistoryDrawer staffId={staffId} onClose={() => setStaffId(null)} />}
        </Suspense>
      </Layout>
    </Layout>
    </OpenStaffCtx.Provider>
  );
}
