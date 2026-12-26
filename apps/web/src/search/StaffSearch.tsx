// "Tìm nhân viên" on Chấm công: type a name or a code, with or without accents, and open that person's days.
import { useContext, useEffect, useState } from 'react';
import { AutoComplete, Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { api } from '../api';
import { OpenStaffCtx } from './staffLink';

type Found = { id: number; code: string; name: string; branchCode: string };
const WAIT_MS = 200;
const MOST = 50; // the API sends no more

export function StaffSearch({ month }: { /** YYYY-MM; empty = the newest days */ month: string }) {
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

  const options = (q && found ? found : []).map((s) => ({
    value: String(s.id),
    label: (
      <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 34 }}>
        <span style={{ whiteSpace: 'normal' }}>{s.name}</span>
        <span className="hg-lb">{s.code}, {s.branchCode}</span>
      </span>
    ),
  }));
  return (
    <AutoComplete
      style={{ width: '100%', maxWidth: 460 }}
      value={text}
      options={options}
      onSearch={setText}
      onSelect={(id: string) => {
        setText('');
        open(Number(id), month);
      }}
      defaultActiveFirstOption
      notFoundContent={!q ? null : (err ?? (found ? 'Không tìm thấy nhân viên này' : 'Đang tìm…'))}
      popupRender={(menu) => (
        <>
          {menu}
          {options.length >= MOST && <div className="hg-lb" style={{ padding: '6px 12px' }}>Gõ thêm chữ để thấy đúng người cần tìm.</div>}
        </>
      )}
    >
      <Input size="large" prefix={<SearchOutlined />} aria-label="Tìm nhân viên để xem, sửa công" placeholder="Tìm nhân viên để xem, sửa công" maxLength={100} style={{ height: 44 }} />
    </AutoComplete>
  );
}
