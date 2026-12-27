// The search box on Chấm công, with or without accents: a name or a code opens that person's days, a street or a branch
// code opens the people of that branch on the day of the page.
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { AutoComplete, Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { api } from '../api';
import type { BranchDay } from '../dashboard/attendanceDay';
import { addressOf, fold } from '../text';
import { OpenStaffCtx } from './staffLink';

type Found = { id: number; code: string; name: string; branchCode: string };
const WAIT_MS = 200;
const MOST = 50; // the API sends no more
const MOST_BRANCHES = 5; // they stand above the people, so they must not push them away

/** Branches of the page, not of the API: it sends 5 at most, and there "tay" is found in every brand name. */
export function findBranches(branches: BranchDay[], text: string): BranchDay[] {
  const needle = fold(text);
  return needle ? branches.filter((b) => fold(b.code).includes(needle) || fold(addressOf(b.name)).includes(needle)) : [];
}

type Props = { /** YYYY-MM; empty = the newest days */ month: string; /** Without these the box finds people only (Bảng công tháng). */ branches?: BranchDay[]; onBranch?: (b: BranchDay) => void };
type Option = { label: ReactNode; value?: string; options?: { value: string; label: ReactNode }[] };

export function StaffSearch({ month, branches = [], onBranch }: Props) {
  const label = onBranch ? 'Tìm nhân viên hoặc chi nhánh' : 'Tìm nhân viên để xem, sửa công';
  const open = useContext(OpenStaffCtx);
  const [text, setText] = useState('');
  const [found, setFound] = useState<Found[] | null>(null); // null: still looking
  const [err, setErr] = useState<string | null>(null);
  const q = text.trim();

  useEffect(() => {
    setFound(null);
    setErr(null);
    if (!q) return;
    let stale = false;
    const t = setTimeout(() => {
      api<{ staff: Found[] }>(`/search?q=${encodeURIComponent(q.slice(0, 100))}`).then(
        (r) => !stale && setFound(r.staff),
        (e: Error) => !stale && setErr(e.message),
      );
    }, WAIT_MS);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [q]);

  const people = (q && found ? found : []).map((s) => ({ value: `s${s.id}`, label: <Line name={s.name} hint={`${s.code}, ${s.branchCode}`} /> }));
  const shops = findBranches(branches, q);
  const shopLines = shops.slice(0, MOST_BRANCHES).map((b) => ({ value: `b${b.branchId}`, label: <Line name={addressOf(b.name)} hint={b.code} /> }));
  // Titles only when both kinds are there; one kind explains itself.
  const options: Option[] = shopLines.length && people.length ? [{ label: 'Chi nhánh', options: shopLines }, { label: 'Nhân viên', options: people }] : [...shopLines, ...people];
  return (
    <AutoComplete
      className="hg-keep" // stays clear while the numbers of another day come
      style={{ width: '100%', maxWidth: 460 }}
      value={text}
      options={options}
      onSearch={setText}
      onSelect={(key: string) => {
        setText('');
        const id = Number(key.slice(1));
        const shop = key[0] === 'b' ? branches.find((b) => b.branchId === id) : undefined;
        if (shop) onBranch?.(shop);
        else if (key[0] === 's') open(id, month);
      }}
      defaultActiveFirstOption
      notFoundContent={!q ? null : (err ?? (found ? `Không tìm thấy nhân viên${onBranch ? ' hay chi nhánh' : ''} này` : 'Đang tìm…'))}
      popupRender={(menu) => (
        <>
          {menu}
          {(people.length >= MOST || shops.length > MOST_BRANCHES) && <div className="hg-lb" style={{ padding: '6px 12px' }}>Còn nữa. Gõ thêm chữ để thấy đúng {onBranch ? 'người, đúng chi nhánh' : 'người cần tìm'}.</div>}
        </>
      )}
    >
      <Input size="large" prefix={<SearchOutlined />} aria-label={label} placeholder={label} maxLength={100} style={{ height: 44 }} />
    </AutoComplete>
  );
}

const Line = ({ name, hint }: { name: string; hint: string }) => (
  <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 34 }}>
    <span style={{ whiteSpace: 'normal' }}>{name}</span>
    <span className="hg-lb">{hint}</span>
  </span>
);
