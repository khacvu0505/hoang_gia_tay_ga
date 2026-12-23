// Khách hàng: find a customer by phone, plate or name, open the history, or add one. Most customers come by themselves from approved sổ thu lines.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Grid, Input, Pagination, Table, Typography } from 'antd';
import { Loading, Page, PageHead } from '../look/Look';
import { PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { go } from '../App';
import { CustomerDrawer } from '../customers/CustomerDrawer';
import { CustomerModal } from '../customers/CustomerModal';
import { type CustomerRow, digits, isPhone, loadCustomers, PAGE_SIZE, phoneText } from '../customers/customers';
import { vndExact } from '../sales/sales';

/** `#/customers?id=5` opens that customer. */
const readId = () => Number(new URLSearchParams(window.location.hash.split('?')[1]).get('id')) || null;
const DEBOUNCE_MS = 250;
/** One bike per line, so a plate and its type stand next to each other. */
const perBike = (all: (string | null)[]) => (all.length ? all.map((x, i) => <div key={i}>{x ?? '–'}</div>) : '–');

export function CustomersPage() {
  const [id, setId] = useState(readId);
  const [text, setText] = useState('');
  const [asked, setAsked] = useState({ q: '', page: 1 });
  const [data, setData] = useState<{ total: number; customers: CustomerRow[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const last = useRef(0);

  useEffect(() => {
    const on = () => setId(readId());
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

  const open = (n: number) => go('customers', `id=${n}`);
  const phone = Grid.useBreakpoint().md === false;
  const nobody = asked.q ? `Không có khách nào khớp "${asked.q}"` : 'Chưa có khách hàng nào';
  const paging = { current: asked.page, pageSize: PAGE_SIZE, total: data?.total ?? 0, hideOnSinglePage: true, showSizeChanger: false, onChange: (page: number) => setAsked((a) => ({ ...a, page })) };
  return (
    <Page>
      <PageHead title="Khách hàng">Khách tự có ở đây khi dòng sổ thu của họ được duyệt. Bấm vào khách để xem lịch sử sửa xe.</PageHead>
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
          <Loading />
        ) : (
          <div className="hg-list">
            {data?.customers.map((c) => (
              <button key={c.id} type="button" className="hg-b" onClick={() => open(c.id)}>
                <b>{c.name ?? phoneText(c.phone)}</b>
                <span className="hg-n">{vndExact(c.paid)}</span>
                <span className="hg-lb">
                  {[c.name && phoneText(c.phone), c.plates.map((p, i) => [p, c.bikes[i]].filter(Boolean).join(' ')).join(', ')].filter(Boolean).join(', ') || 'chưa có biển số'}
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
        rowKey="id"
        loading={loading}
        dataSource={data?.customers}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: nobody }}
        pagination={paging}
        onRow={(c) => ({ onClick: () => open(c.id), style: { cursor: 'pointer' } })}
        columns={[
          { title: 'Điện thoại', key: 'phone', render: (_, c) => <a>{phoneText(c.phone)}</a> },
          { title: 'Tên', key: 'name', render: (_, c) => c.name ?? <Typography.Text type="secondary">chưa có tên</Typography.Text> },
          { title: 'Biển số xe', key: 'plates', render: (_, c) => perBike(c.plates) },
          { title: 'Loại xe', key: 'bikes', render: (_, c) => perBike(c.bikes) },
          { title: 'Lần gần nhất', key: 'last', render: (_, c) => (c.lastVisit ? dayjs(c.lastVisit).format('DD/MM/YYYY') : 'chưa ghé') },
          { title: 'Số lần', dataIndex: 'visits', align: 'right' },
          { title: 'Đã trả', key: 'paid', align: 'right', render: (_, c) => vndExact(c.paid) },
        ]}
      />
      )}
      <CustomerDrawer id={id} onClose={() => go('customers')} onChanged={() => void load()} />
      {adding && (
        <CustomerModal
          phone={isPhone(text) ? digits(text) : ''}
          onClose={() => setAdding(false)}
          onSaved={(n) => {
            setAdding(false);
            void load();
            open(n);
          }}
        />
      )}
    </Page>
  );
}
