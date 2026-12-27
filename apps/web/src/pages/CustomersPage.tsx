// Khách hàng: find a customer by phone, plate or name, open the history, or add one. Most customers come by themselves from approved sổ thu lines.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Grid, Input, Pagination, Table, Typography } from 'antd';
import { Page, PageHead } from '../look/Look';
import { GhostRows } from '../look/Waiting';
import { PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { go } from '../App';
import { CustomerDrawer } from '../customers/CustomerDrawer';
import { CustomerModal } from '../customers/CustomerModal';
import { type CustomerRow, digits, isPhone, linkOf, loadCustomers, PAGE_SIZE, phoneText, readLink } from '../customers/customers';
import { vndExact } from '../sales/sales';

/** `#/customers?id=5` opens that customer, `?plate=10002` the visits of that plate without a phone. */
const readOpen = () => readLink(window.location.hash);
const keyOf = (c: CustomerRow) => linkOf(c.id, c.plates[0]);
const none = <Typography.Text type="secondary">không có</Typography.Text>;
const DEBOUNCE_MS = 250;
/** One bike per line, so a plate and its type stand next to each other. */
const perBike = (all: (string | null)[]) => (all.length ? all.map((x, i) => <div key={i}>{x ?? '–'}</div>) : '–');

export function CustomersPage() {
  const [link, setLink] = useState(readOpen);
  const [text, setText] = useState('');
  const [asked, setAsked] = useState({ q: '', page: 1 });
  const [data, setData] = useState<{ total: number; customers: CustomerRow[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const last = useRef(0);

  useEffect(() => {
    const on = () => setLink(readOpen());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setAsked((a) => (a.q === text.trim() ? a : { q: text.trim(), page: 1 })), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text]);

  const load = useCallback(async () => {
    const mine = ++last.current; // a slow older answer must not replace a newer one
    setLoading(true);
    try {
      const d = await loadCustomers(asked.q, asked.page);
      if (mine !== last.current) return;
      setData(d);
      setErr(null);
    } catch (e) {
      if (mine === last.current) setErr((e as Error).message);
    } finally {
      if (mine === last.current) setLoading(false);
    }
  }, [asked]);
  useEffect(() => void load(), [load]);

  const open = (to: string) => go('customers', to);
  const phone = Grid.useBreakpoint().md === false;
  const nobody = asked.q ? `Không có khách nào khớp "${asked.q}"` : 'Chưa có khách hàng nào';
  const paging = { current: asked.page, pageSize: PAGE_SIZE, total: data?.total ?? 0, hideOnSinglePage: true, showSizeChanger: false, onChange: (page: number) => setAsked((a) => ({ ...a, page })) };
  return (
    <Page>
      <PageHead title="Khách hàng">Khách tự có ở đây khi dòng sổ thu của họ được duyệt; lượt không có số điện thoại thì gom theo biển số xe. Bấm vào khách để xem lịch sử sửa xe.</PageHead>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Input.Search allowClear aria-label="Tìm khách hàng" placeholder="Tìm số điện thoại, biển số hoặc tên" style={{ width: phone ? '100%' : 340 }} value={text} onChange={(e) => setText(e.target.value)} />
        {data && <Typography.Text type="secondary">{data.total.toLocaleString('vi-VN')} khách</Typography.Text>}
        <Button type="primary" icon={<PlusOutlined />} style={{ marginInlineStart: 'auto' }} onClick={() => setAdding(true)}>
          Thêm khách hàng
        </Button>
      </div>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}
      {phone ? (
        loading && !data ? (
          <GhostRows n={12} />
        ) : (
          <div className={loading ? 'hg-list hg-old' : 'hg-list'} aria-busy={loading}>
            {data?.customers.map((c) => (
              <button key={keyOf(c)} type="button" className="hg-b" onClick={() => open(keyOf(c))}>
                <b>{c.name ?? (c.phone ? phoneText(c.phone) : `Xe ${c.plates[0]}`)}</b>
                <span className="hg-n">{vndExact(c.paid)}</span>
                <span className="hg-lb">
                  {c.phone === null
                    ? [c.bikes[0], 'không có số điện thoại'].filter(Boolean).join(', ')
                    : [c.name && phoneText(c.phone), c.plates.map((p, i) => [p, c.bikes[i]].filter(Boolean).join(' ')).join(', ')].filter(Boolean).join(', ') || 'chưa có biển số'}
                </span>
                <span className="hg-lb">{c.visits ? `${c.visits} lần, ${dayjs(c.lastVisit).format('DD/MM')}` : 'chưa ghé'}</span>
              </button>
            ))}
            {data?.customers.length === 0 && <p className="hg-lb" style={{ padding: 16 }}>{nobody}</p>}
            <Pagination {...paging} showLessItems size="small" style={{ padding: 12 }} />
          </div>
        )
      ) : (
      <Table<CustomerRow>
        size="small"
        rowKey={keyOf}
        loading={loading}
        dataSource={data?.customers}
        locale={{ emptyText: nobody }}
        pagination={paging}
        onRow={(c) => ({ onClick: () => open(keyOf(c)), style: { cursor: 'pointer' } })}
        columns={[
          { title: 'Điện thoại', key: 'phone', render: (_, c) => (c.phone ? <a>{phoneText(c.phone)}</a> : none) },
          { title: 'Tên', key: 'name', render: (_, c) => c.name ?? (c.phone ? <Typography.Text type="secondary">chưa có tên</Typography.Text> : none) },
          { title: 'Biển số xe', key: 'plates', render: (_, c) => (c.phone ? perBike(c.plates) : <a>{c.plates[0]}</a>) },
          { title: 'Loại xe', key: 'bikes', render: (_, c) => perBike(c.bikes) },
          { title: 'Lần gần nhất', key: 'last', render: (_, c) => (c.lastVisit ? dayjs(c.lastVisit).format('DD/MM/YYYY') : 'chưa ghé') },
          { title: 'Số lần', dataIndex: 'visits', align: 'right' },
          { title: 'Đã trả', key: 'paid', align: 'right', render: (_, c) => vndExact(c.paid) },
        ]}
      />
      )}
      <CustomerDrawer link={link} onClose={() => go('customers')} onChanged={() => void load()} />
      {adding && (
        <CustomerModal
          phone={isPhone(text) ? digits(text) : ''}
          onClose={() => setAdding(false)}
          onSaved={(n) => {
            setAdding(false);
            void load();
            open(linkOf(n, null));
          }}
        />
      )}
    </Page>
  );
}
