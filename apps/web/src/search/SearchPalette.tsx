// ⌘K / Ctrl+K search: pages (matched here), staff and branches (from the API). ↑ ↓ to move, Enter to open, Esc to close.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Empty, Input, Modal, Spin, theme, Typography, type InputRef } from 'antd';
import { api } from '../api';
import { addressOf, fold } from '../text';

export type SearchPick =
  | { kind: 'page'; key: string }
  | { kind: 'staff'; id: number }
  | { kind: 'branch'; id: number } // its people in Chấm công
  | { kind: 'sales'; code: string }; // its page in Kinh doanh

type Result = { staff: { id: number; code: string; name: string; branchCode: string }[]; branches: { id: number; code: string; name: string }[] };
type Item = { id: string; group: string; title: string; hint: string; pick: SearchPick };

const DEBOUNCE_MS = 200;

export function SearchPalette({
  open,
  onClose,
  onPick,
  pages,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (p: SearchPick) => void;
  pages: { key: string; label: string }[];
}) {
  const { token } = theme.useToken();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Result>({ staff: [], branches: [] });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const input = useRef<InputRef>(null);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setRes({ staff: [], branches: [] });
    setActive(0);
    setTimeout(() => input.current?.focus(), 50);
  }, [open]);

  useEffect(() => {
    const text = q.trim();
    if (!text) {
      setRes({ staff: [], branches: [] });
      setLoading(false);
      return;
    }
    let stale = false;
    setLoading(true);
    const t = setTimeout(() => {
      api<Result>(`/search?q=${encodeURIComponent(text.slice(0, 100))}`)
        .then((r) => {
          if (stale) return;
          setRes(r);
          setErr(null);
        })
        .catch((e: Error) => {
          if (stale) return;
          setRes({ staff: [], branches: [] });
          setErr(e.message);
        })
        .finally(() => !stale && setLoading(false));
    }, DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [q]);

  const items: Item[] = useMemo(() => {
    const needle = fold(q);
    const pageItems = pages
      .filter((p) => !needle || fold(p.label).includes(needle))
      .map((p) => ({ id: `p-${p.key}`, group: 'Trang', title: p.label, hint: 'Mở trang', pick: { kind: 'page', key: p.key } as SearchPick }));
    return [
      ...res.staff.slice(0, 10).map((s) => ({
        id: `s-${s.id}`,
        group: 'Nhân viên',
        title: `${s.code} – ${s.name}`,
        hint: `${s.branchCode} · xem lịch sử`,
        pick: { kind: 'staff', id: s.id } as SearchPick,
      })),
      ...res.branches.flatMap((b) => {
        const line = { group: 'Chi nhánh', title: `${b.code} – ${addressOf(b.name)}` };
        return [
          { ...line, id: `k-${b.id}`, hint: 'Xem kinh doanh', pick: { kind: 'sales', code: b.code } as SearchPick },
          { ...line, id: `b-${b.id}`, hint: 'Xem chấm công', pick: { kind: 'branch', id: b.id } as SearchPick },
        ];
      }),
      ...pageItems,
    ];
  }, [q, res, pages]);

  useEffect(() => setActive(0), [items.length]);

  const choose = (it: Item | undefined) => {
    if (!it) return;
    onClose();
    onPick(it.pick);
  };

  return (
    <Modal open={open} zIndex={1100} onCancel={onClose} footer={null} closable={false} mask={{ closable: true }} width={560} destroyOnHidden styles={{ body: { padding: 0 } }}>
      <Input
        ref={input}
        size="large"
        variant="borderless"
        placeholder="Tìm nhân viên (mã hoặc tên), chi nhánh, trang…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, items.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            choose(items[active]);
          }
        }}
        suffix={loading ? <Spin size="small" /> : <Typography.Text type="secondary">Esc</Typography.Text>}
        style={{ padding: '12px 16px', borderBottom: `1px solid ${token.colorBorderSecondary}` }}
      />
      <div role="listbox" style={{ maxHeight: 380, overflowY: 'auto', padding: 8 }}>
        {items.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={loading ? 'Đang tìm…' : (err ?? 'Không tìm thấy')} />
        ) : (
          items.map((it, i) => (
            <div key={it.id}>
              {(i === 0 || items[i - 1].group !== it.group) && (
                <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, padding: '8px 8px 4px' }}>
                  {it.group}
                </Typography.Text>
              )}
              <div
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(it)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '8px 10px',
                  borderRadius: token.borderRadius,
                  cursor: 'pointer',
                  background: i === active ? token.controlItemBgActive : 'transparent',
                }}
              >
                <span>{it.title}</span>
                <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                  {it.hint}
                </Typography.Text>
              </div>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
