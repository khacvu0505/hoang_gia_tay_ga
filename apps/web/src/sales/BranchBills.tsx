// The hóa đơn of one branch, for a month, chosen days or one day. Only to look at: they are corrected on Duyệt sổ thu.
import { useEffect, useState, type RefObject } from 'react';
import { Alert, Button, Input, Table, Tag } from 'antd';
import dayjs from 'dayjs';
import { go } from '../App';
import { phoneText } from '../customers/customers';
import { BillView } from '../ledger/LineEditor';
import { Seg } from '../look/Look';
import { BILL_STATE, BILLS_A_PAGE, type BranchBill, loadBills, type Span, spanName, useLoad } from './branch';
import { vndExact } from './sales';
import { dm } from './view';

/** `picked`: the day last clicked in the table, else the newest one. Always one click away from the whole month or all chosen days (`whole`), and back. */
export function BranchBills({ code, span, picked, whole, onWhole, head }: { code: string; span: Span; picked: string; whole: boolean; onWhole: (whole: boolean) => void; head: RefObject<HTMLHeadingElement | null> }) {
  const day = whole ? null : picked;
  const [text, setText] = useState('');
  const [asked, setAsked] = useState({ q: '', page: 1 });
  useEffect(() => {
    const t = setTimeout(() => setAsked((a) => (a.q === text.trim() ? a : { q: text.trim(), page: 1 })), 250);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => setAsked((a) => (a.page === 1 ? a : { ...a, page: 1 })), [day]);
  const { data, err, loading } = useLoad(`${code}|${day ?? span}|${asked.q}|${asked.page}`, () => loadBills(code, day ? [day, day] : span, asked.q, asked.page));
  const when = day ? `ngày ${dm(day)}` : spanName(span);
  const oneDay = typeof span !== 'string' && span[0] === span[1];
  return (
    <section>
      <div className="hg-head" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="hg-h" ref={head} tabIndex={-1} style={{ scrollMarginTop: 16 }}>
            Hóa đơn {when}
            {data && !asked.q && ` (${data.total.toLocaleString('vi-VN')})`}
          </h2>
          <p className="hg-lb">Chỉ để đối chiếu, không cộng vào doanh thu. Bấm vào hóa đơn để xem từng món và ảnh.</p>
        </div>
        <div className="hg-acts">
          {!oneDay && <Seg
            label="Xem hóa đơn của"
            value={whole ? 'month' : 'day'}
            onChange={(v) => onWhole(v === 'month')}
            options={[
              { value: 'day', label: `Ngày ${dm(picked)}` },
              { value: 'month', label: typeof span === 'string' ? 'Cả tháng' : 'Tất cả ngày đã chọn' },
            ]}
          />}
          <Input.Search allowClear aria-label="Tìm hóa đơn" placeholder="Số hóa đơn, biển số, điện thoại" style={{ width: 340, maxWidth: '100%' }} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
      </div>
      {err && <Alert type="error" showIcon title={`Không tải được hóa đơn: ${err}`} />}
      {!!data?.undated && (
        <Alert style={{ marginBottom: 12 }} type="warning" title={`${data.undated} hóa đơn chưa đọc được ngày nên không nằm trong tháng nào.`} action={<Button onClick={() => go('ledger')}>Duyệt sổ thu</Button>} />
      )}
      {!err && (
        <Table<BranchBill>
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={data?.bills}
          locale={{ emptyText: asked.q ? `Không có hóa đơn nào khớp "${asked.q}"` : `Không có hóa đơn nào ${when}` }}
          pagination={{ current: asked.page, pageSize: BILLS_A_PAGE, total: data?.total ?? 0, hideOnSinglePage: true, showSizeChanger: false, onChange: (page) => setAsked((a) => ({ ...a, page })) }}
          expandable={{ expandRowByClick: true, expandedRowRender: (b) => <BillView bill={b} amount={vndExact} /> }}
          columns={[
            {
              title: 'Số, ngày',
              key: 'no',
              render: (_, b) => (
                <>
                  <b>{b.serial ?? '?'}</b> <span className="hg-lb">{b.date && dm(b.date)}</span>
                  {b.paperDate && <div className="hg-lb">trên giấy: {dayjs(b.paperDate).format('DD/MM/YYYY')}</div>}
                </>
              ),
            },
            { title: 'Xe', key: 'plate', render: (_, b) => [b.plate ?? 'không rõ biển', b.bike].filter(Boolean).join(' ') },
            { title: 'Khách', key: 'who', responsive: ['md'], render: (_, b) => [b.customerName, b.phone && phoneText(b.phone)].filter(Boolean).join(', ') || '–' },
            { title: 'Trạng thái', key: 'state', responsive: ['md'], render: (_, b) => <State b={b} /> },
            {
              title: 'Tổng',
              key: 'total',
              align: 'right',
              render: (_, b) => (
                <>
                  {b.total === null ? '–' : vndExact(b.total)}
                  {b.state !== 'matched' && <div className="hg-lb hg-only-phone">{BILL_STATE[b.state]}</div>}
                </>
              ),
            },
          ]}
        />
      )}
    </section>
  );
}

const State = ({ b }: { b: BranchBill }) => (b.state === 'matched' ? <span className="hg-lb">✓ {BILL_STATE.matched}</span> : <Tag color="warning">{BILL_STATE[b.state]}</Tag>);
