import { lazy, Suspense, useCallback, useEffect, useState } from 'react';

// Each page is its own chunk, loaded the first time it is opened.
const OverviewPage = lazy(() => import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const PayrollPage = lazy(() => import('./pages/PayrollPage').then((m) => ({ default: m.PayrollPage })));
const KpiTargetsPage = lazy(() => import('./pages/KpiTargetsPage').then((m) => ({ default: m.KpiTargetsPage })));
const CustomersPage = lazy(() => import('./pages/CustomersPage').then((m) => ({ default: m.CustomersPage })));
const LedgerPage = lazy(() => import('./pages/LedgerPage').then((m) => ({ default: m.LedgerPage })));
const SalesPage = lazy(() => import('./pages/SalesPage').then((m) => ({ default: m.SalesPage })));
const UploadPage = lazy(() => import('./pages/UploadPage').then((m) => ({ default: m.UploadPage })));
const RulesPage = lazy(() => import('./pages/RulesPage').then((m) => ({ default: m.RulesPage })));
const CatalogPage = lazy(() => import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const SourcesPage = lazy(() => import('./pages/SourcesPage').then((m) => ({ default: m.SourcesPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const LogPage = lazy(() => import('./pages/LogPage').then((m) => ({ default: m.LogPage })));
const MessagesPage = lazy(() => import('./pages/MessagesPage').then((m) => ({ default: m.MessagesPage })));
const ClosuresPage = lazy(() => import('./pages/ClosuresPage').then((m) => ({ default: m.ClosuresPage })));
import { useAssistantOn } from './assistant/assistant';
import { ACCOUNTANT_PAGES, mayOpen, useMe } from './auth/auth';
import { CrashGuard } from './log/CrashGuard';
import { MENU_COLUMN, useMedia } from './look/screen';
import { watchTables } from './look/leave';
import { AttendanceFrame, BranchFrame, OverviewFrame, PageFrame, SalesFrame } from './look/Waiting';
import { IcAsk, IcMenu, IcSearch } from './shell/icons';
import { Sidebar, TabBar } from './shell/Sidebar';
import type { SearchPick } from './search/SearchPalette';
import { askFirst } from './leave';
import { OpenStaffCtx } from './search/staffLink';
import { useLedgerCount, useTodoCount } from './todo';

// Loaded the first time they are opened, so they stay out of the first download.
const SearchPalette = lazy(() => import('./search/SearchPalette').then((m) => ({ default: m.SearchPalette })));
const AssistantDrawer = lazy(() => import('./assistant/AssistantDrawer').then((m) => ({ default: m.AssistantDrawer })));
const StaffHistoryWindow = lazy(() => import('./search/StaffHistoryWindow').then((m) => ({ default: m.StaffHistoryWindow })));

// Pages live in the URL hash (#/upload): a refresh keeps the page and no router is needed.
const PAGE_KEYS = ['overview', 'attendance', 'payroll', 'sales', 'customers', 'upload', 'errors', 'ledger', 'messages', 'sources', 'catalog', 'rules', 'closures', 'kpi-targets', 'users', 'notifications', 'log'] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

const SIDER_KEY = 'hg.sider.folded';

function readHash(): PageKey {
  const k = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (k === 'dashboard') return 'attendance'; // old links (before the company overview existed)
  if (k === 'errors') return 'upload'; // the rows waiting for an answer are a part of that page, which scrolls to them
  return (PAGE_KEYS as readonly string[]).includes(k) ? (k as PageKey) : 'overview';
}
export const go = (k: PageKey, query = '') => (window.location.hash = `/${k}${query ? `?${query}` : ''}`);

export const PAGE_LABELS: { key: PageKey; label: string }[] = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'attendance', label: 'Chấm công' },
  { key: 'payroll', label: 'Bảng lương' },
  { key: 'sales', label: 'Kinh doanh' },
  { key: 'customers', label: 'Khách hàng' },
  { key: 'upload', label: 'Nhập chấm công' },
  { key: 'ledger', label: 'Duyệt sổ thu' },
  { key: 'messages', label: 'Marketing' },
  { key: 'catalog', label: 'Chi nhánh, nhân sự' },
  { key: 'rules', label: 'Quy tắc chấm công' },
  { key: 'closures', label: 'Lịch nghỉ chi nhánh' },
  { key: 'kpi-targets', label: 'Chỉ tiêu KPI' },
  { key: 'sources', label: 'Kết nối phần mềm' },
  { key: 'users', label: 'Người dùng' },
  { key: 'notifications', label: 'Thông báo' },
  { key: 'log', label: 'Nhật ký hệ thống' },
];
/** What stands there until the page comes. */
function Frame({ page }: { page: PageKey }) {
  if (page === 'overview') return <OverviewFrame />;
  if (page === 'attendance') return <AttendanceFrame />;
  if (page === 'sales') return window.location.hash.includes('branch=') ? <BranchFrame /> : <SalesFrame />;
  return <PageFrame page={page} title={PAGE_LABELS.find((p) => p.key === page)?.label} />;
}
const SAMPLE = 'Dữ liệu mẫu — không phải số thật';
/** The app before it is known who is there: the same places, without a menu. */
export const AppFrame = () => (
  <div className={`hg-app hg-late${localStorage.getItem(SIDER_KEY) === '1' ? ' folded' : ''}`}>
    <aside className="hg-side-menu">
      <div className="hg-logo">{localStorage.getItem(SIDER_KEY) !== '1' && <img src="/hoanggia-logo.webp" alt="" width={99} height={40} />}</div>
    </aside>
    <main className="hg-main">
      <div className="hg-topbar">
        <img src="/hoanggia-logo.webp" alt="" width={74} height={30} />
      </div>
      <div className="hg-sample">{SAMPLE}</div>
      <div className="hg-in">
        <Frame page={readHash()} />
      </div>
    </main>
  </div>
);
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform);

export function App() {
  const me = useMe();
  const [asked, setPage] = useState<PageKey>(readHash);
  // A page this person may not open (an old link, or just the start page) becomes their first page.
  const page = mayOpen(me.role, asked) ? asked : (ACCOUNTANT_PAGES[0] as PageKey);
  const wide = useMedia(MENU_COLUMN);

  // Wide screens: the user folds the menu to icons (remembered). Phones: it slides in from a button.
  const [folded, setFolded] = useState(() => localStorage.getItem(SIDER_KEY) === '1');
  const [menuOpen, setMenuOpen] = useState(false);
  const fold = (f: boolean) => {
    setFolded(f);
    localStorage.setItem(SIDER_KEY, f ? '1' : '0');
  };

  const [searchOpen, setSearchOpen] = useState(false);
  const todo = useTodoCount();
  const ledger = useLedgerCount();
  const [staffId, setStaffId] = useState<number | null>(null);
  const [staffMonth, setStaffMonth] = useState<string | undefined>();
  const openStaff = useCallback((id: number, month?: string) => {
    setStaffId(id);
    setStaffMonth(month);
  }, []);
  useEffect(watchTables, []);
  const canAsk = useAssistantOn(me.role === 'owner');
  const [askOpen, setAskOpen] = useState(false);
  const [askUsed, setAskUsed] = useState(false);
  const [searchUsed, setSearchUsed] = useState(false); // mount once, then keep (so closing animates)
  const [drawerUsed, setDrawerUsed] = useState(false);
  useEffect(() => {
    if (searchOpen) setSearchUsed(true);
  }, [searchOpen]);
  useEffect(() => {
    if (staffId !== null) setDrawerUsed(true);
  }, [staffId]);

  useEffect(() => {
    let now = readHash();
    const on = () => {
      const [next, to] = [readHash(), window.location.hash];
      if (next !== now && askFirst(() => (window.location.hash = to))) {
        history.replaceState(null, '', `#/${now}`); // the page stays until the person says to leave
        return;
      }
      now = next;
      setPage(next);
    };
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
    else if (p.kind === 'sales') go('sales', `branch=${encodeURIComponent(p.code)}`);
    else go('attendance', `branch=${p.id}`);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [menuOpen]);

  const open = (k: PageKey) => {
    setMenuOpen(false);
    if (k === page) window.scrollTo({ top: 0 });
    go(k);
  };
  const search = () => {
    setMenuOpen(false);
    setSearchOpen(true);
  };
  const askAi = () => {
    setMenuOpen(false);
    setAskUsed(true);
    setAskOpen(true);
  };
  const counts = { upload: todo, ledger };
  const small = wide && folded;

  return (
    <OpenStaffCtx.Provider value={openStaff}>
      <div className={`hg-app${small ? ' folded' : ''}${!wide && menuOpen ? ' menu-open' : ''}`}>
        {/* The log has no line of its own in the menu: it is a part of Kết nối phần mềm. */}
        <Sidebar page={page} role={me.role} counts={counts} folded={small} canFold={wide} foldKey={IS_MAC ? '⌘B' : 'Ctrl+B'} onFold={fold} onGo={open} onSearch={search} onAsk={canAsk ? askAi : undefined} />
        <div className="hg-veil" onClick={() => setMenuOpen(false)} />
        <main className="hg-main">
          <div className="hg-topbar">
            <img src="/hoanggia-logo.webp" alt="Hoàng Gia" width={74} height={30} />
            <button type="button" className="hg-b hg-sq-btn" aria-label="Tìm kiếm" onClick={search}>
              <IcSearch />
            </button>
            {canAsk && (
              <button type="button" className="hg-b hg-sq-btn" aria-label="Trợ lý AI" onClick={askAi}>
                <IcAsk />
              </button>
            )}
            <button type="button" className="hg-b hg-sq-btn" aria-label="Mở menu" aria-expanded={menuOpen} aria-controls="menu" onClick={() => setMenuOpen(true)}>
              <IcMenu />
            </button>
          </div>
          <div className="hg-sample">{SAMPLE}</div>
          <div className="hg-in">
            <CrashGuard key={page}>
            <Suspense fallback={<Frame page={page} />}>
              {page === 'overview' && <OverviewPage />}
              {page === 'attendance' && <DashboardPage />}
              {page === 'payroll' && <PayrollPage />}
              {page === 'sales' && <SalesPage />}
              {page === 'customers' && <CustomersPage />}
              {page === 'kpi-targets' && <KpiTargetsPage />}
              {page === 'upload' && <UploadPage />}
              {page === 'ledger' && <LedgerPage />}
              {page === 'messages' && <MessagesPage />}
              {page === 'sources' && <SourcesPage />}
              {page === 'catalog' && <CatalogPage />}
              {page === 'rules' && <RulesPage />}
              {page === 'closures' && <ClosuresPage />}
              {page === 'users' && <UsersPage />}
              {page === 'notifications' && <NotificationsPage />}
              {page === 'log' && <LogPage />}
            </Suspense>
            </CrashGuard>
          </div>
        </main>
        <TabBar page={page} onGo={open} />
        {/* One boundary each: if they shared one, the drawer's first load would hide the closing search box
            mid-animation, and its invisible layer would stay on top and block every click. */}
        <Suspense fallback={null}>
          {searchUsed && <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} onPick={onPick} pages={PAGE_LABELS.filter((p) => mayOpen(me.role, p.key) && (p.key !== 'ledger' || ledger.any))} />}
        </Suspense>
        <Suspense fallback={null}>{askUsed && <AssistantDrawer open={askOpen} onClose={() => setAskOpen(false)} />}</Suspense>
        <Suspense fallback={null}>{drawerUsed && <StaffHistoryWindow staffId={staffId} month={staffMonth} onClose={() => setStaffId(null)} />}</Suspense>
      </div>
    </OpenStaffCtx.Provider>
  );
}
