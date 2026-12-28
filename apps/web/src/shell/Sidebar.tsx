// The menu: a column on the left on wide screens (can fold to icons), a sheet from the left on a phone, plus four items at the bottom there.
import { useState, type ReactNode } from 'react';
import type { PageKey } from '../App';
import { AccountMenu } from '../auth/AccountMenu';
import { mayOpen, type Role } from '../auth/auth';
import { useThemeMode } from '../theme';
import { IcAsk, IcBook, IcClock, IcDown, IcFold, IcHome, IcMessage, IcMoon, IcPay, IcPeople, IcSearch, IcSet, IcShop, IcSun, IcUnfold, IcUpload } from './icons';

type Item = { key: PageKey; label: string; icon: ReactNode; count?: number };
export type Counts = { upload: number; ledger: { todo: number; any: boolean } };

const VIEW: Item[] = [
  { key: 'overview', icon: <IcHome />, label: 'Tổng quan' },
  { key: 'attendance', icon: <IcClock />, label: 'Chấm công' },
  { key: 'payroll', icon: <IcPay />, label: 'Bảng lương' },
  { key: 'sales', icon: <IcShop />, label: 'Kinh doanh' },
  { key: 'customers', icon: <IcPeople />, label: 'Khách hàng' },
];
/** On a phone money comes right after the overview (user, 26/12), in the bottom bar and in the menu sheet. */
const PHONE_ORDER: PageKey[] = ['overview', 'sales', 'attendance', 'payroll', 'customers'];
const VIEW_PHONE = PHONE_ORDER.map((k) => VIEW.find((i) => i.key === k)!);
/** What is set up once: closed until it is needed. */
const SETTINGS: { key: PageKey; label: string }[] = [
  { key: 'users', label: 'Người dùng' },
  { key: 'catalog', label: 'Chi nhánh, nhân sự' },
  { key: 'sources', label: 'Kết nối phần mềm' },
  { key: 'rules', label: 'Quy tắc chấm công' },
  { key: 'closures', label: 'Lịch nghỉ chi nhánh' },
  { key: 'kpi-targets', label: 'Chỉ tiêu KPI' },
  { key: 'notifications', label: 'Thông báo' },
  { key: 'log', label: 'Nhật ký hệ thống' },
];
/** Duyệt sổ thu only once photos have been read; before that there is nothing to approve. */
const daily = (c: Counts): Item[] => [
  { key: 'upload', icon: <IcUpload />, label: 'Nhập chấm công', count: c.upload },
  ...(c.ledger.any ? [{ key: 'ledger' as const, icon: <IcBook />, label: 'Duyệt sổ thu', count: c.ledger.todo }] : []),
  { key: 'messages', icon: <IcMessage />, label: 'Marketing' },
];

function MenuItem({ item, on, onGo, folded }: { item: Item; on: boolean; onGo: (k: PageKey) => void; folded: boolean }) {
  return (
    <button type="button" className={`hg-b hg-it${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined} aria-label={folded ? item.label : undefined} title={folded ? item.label : undefined} onClick={() => onGo(item.key)}>
      {item.icon}
      <span>{item.label}</span>
      {!!item.count && <span className="hg-count">{item.count}</span>}
    </button>
  );
}

export function Sidebar({ page, role, counts, folded, canFold, foldKey, onFold, onGo, onSearch, onAsk }: { page: PageKey; role: Role; counts: Counts; folded: boolean; canFold: boolean; foldKey: string; onFold: (f: boolean) => void; onGo: (k: PageKey) => void; onSearch: () => void; /** Not given: the assistant is off or not for this person. */ onAsk?: () => void }) {
  const { dark, toggle } = useThemeMode();
  const settings = SETTINGS.filter((s) => mayOpen(role, s.key));
  const inSettings = settings.some((s) => s.key === page);
  const [open, setOpen] = useState(inSettings);
  const group = (items: Item[]) => items.map((i) => <MenuItem key={i.key} item={i} on={i.key === page} onGo={onGo} folded={folded} />);
  const fold = canFold && (
    <button type="button" className="hg-b hg-sq-btn" aria-label={folded ? 'Mở rộng menu' : 'Thu gọn menu'} aria-expanded={!folded} title={`${folded ? 'Mở rộng' : 'Thu gọn'} menu (${foldKey})`} onClick={() => onFold(!folded)}>
      {folded ? <IcUnfold /> : <IcFold />}
    </button>
  );
  return (
    <aside className="hg-side-menu" id="menu">
      <div className="hg-logo">
        {!folded && <img src="/hoanggia-logo.webp" alt="Hoàng Gia" width={99} height={40} />}
        {fold}
      </div>
      <nav aria-label="Menu chính">
        <button type="button" className="hg-b hg-it" onClick={onSearch} aria-label="Tìm kiếm" title={folded ? 'Tìm kiếm' : undefined}>
          <IcSearch />
          <span>Tìm kiếm</span>
        </button>
        {onAsk && (
          <button type="button" className="hg-b hg-it hg-ask-it" onClick={onAsk} aria-label="Trợ lý AI" title={folded ? 'Trợ lý AI' : undefined}>
            <IcAsk />
            <span>
              <b>Trợ lý AI</b>
              <small>Hỏi doanh thu, chấm công</small>
            </span>
          </button>
        )}
        <h3>Xem</h3>
        {group(canFold ? VIEW : VIEW_PHONE)}
        <h3>Làm mỗi ngày</h3>
        {group(daily(counts))}
        <div className="hg-set">
          <button
            type="button"
            className={`hg-b hg-it${folded && inSettings ? ' on' : ''}`}
            aria-expanded={open && !folded}
            aria-controls="settings"
            aria-label={folded ? 'Thiết lập' : undefined}
            title={folded ? 'Thiết lập' : undefined}
            onClick={() => {
              // Folded to icons there is no room for the list: open the menu with it.
              if (folded) onFold(false);
              setOpen(folded || !open);
            }}
          >
            <IcSet />
            <span>Thiết lập</span>
            <IcDown />
          </button>
          <div className="hg-fold" id="settings">
            <div>
              {settings.map((s) => (
                <button key={s.key} type="button" className={`hg-b hg-it${s.key === page ? ' on' : ''}`} aria-current={s.key === page ? 'page' : undefined} onClick={() => onGo(s.key)}>
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </nav>
      <div className="hg-me">
        <AccountMenu compact={folded} />
        <button type="button" className="hg-b hg-sq-btn" aria-label={dark ? 'Đổi sang nền sáng' : 'Đổi sang nền tối'} title={dark ? 'Đổi sang nền sáng' : 'Đổi sang nền tối'} onClick={toggle}>
          {dark ? <IcSun /> : <IcMoon />}
        </button>
      </div>
    </aside>
  );
}

/** Phone: the pages opened most, under the thumb. */
export function TabBar({ page, onGo }: { page: PageKey; onGo: (k: PageKey) => void }) {
  return (
    <nav className="hg-tabbar" aria-label="Menu nhanh">
      {/* Once a month: not among the four under the thumb. */}
      {VIEW_PHONE.filter((i) => i.key !== 'payroll').map((i) => (
        <button key={i.key} type="button" className={`hg-b${i.key === page ? ' on' : ''}`} aria-current={i.key === page ? 'page' : undefined} onClick={() => onGo(i.key)}>
          {i.icon}
          {i.label}
        </button>
      ))}
    </nav>
  );
}
