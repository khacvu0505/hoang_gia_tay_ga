// One line of the sổ thu, opened: correct what was read, join the right hóa đơn, then approve or leave it out.
import { useState } from 'react';
import { App, Button, Col, Form, Input, InputNumber, Row, Select, Space, Typography } from 'antd';
import { foldSearch } from '../text';
import { type Bill, billLabel, confirmLine, type Line, type LineBody, removeLine, reopenLine, saveBill, thousands } from './ledger';
import { BillPhoto } from './Photo';

type Values = Omit<LineBody, 'cash' | 'transfer'> & { cash: number | null; transfer: number | null };

const money = {
  min: 0,
  max: 500_000,
  precision: 0,
  controls: false,
  suffix: 'nghìn',
  style: { width: '100%' },
  formatter: (v: number | string | undefined) => `${v ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  parser: (v: string | undefined) => (v ? Number(v.replace(/\D/g, '')) : null) as number,
};

/** `reload` shows new data but keeps this line open, with what was typed. */
export function LineEditor({ line, freeBills, onDone, reload }: { line: Line; freeBills: Bill[]; onDone: () => Promise<void>; reload: () => Promise<void> }) {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [busy, setBusy] = useState(false);
  const bills = line.bill ? [line.bill, ...freeBills] : freeBills;
  const billId = Form.useWatch('billId', form);
  const bill = bills.find((b) => b.id === (billId === undefined ? line.bill?.id : billId));

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      message.success(done);
      await onDone();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (line.status !== 'draft')
    return (
      <Space orientation="vertical" size={8} style={{ width: '100%' }}>
        {line.bill && <BillView bill={line.bill} onSaved={reload} />}
        <Button loading={busy} onClick={() => void run(() => reopenLine(line.id), `Đã mở lại dòng ${line.rowNo}.`)}>
          Mở lại để sửa
        </Button>
      </Space>
    );

  const save = (v: Values) => {
    const clean = (s: string | null) => s?.trim() || null;
    const dong = (n: number | null) => (n ? n * 1000 : null);
    return run(
      () => confirmLine(line.id, { plate: clean(v.plate), phone: clean(v.phone), bike: clean(v.bike), work: clean(v.work), cash: dong(v.cash), transfer: dong(v.transfer), billId: v.billId ?? null }),
      `Đã duyệt dòng ${line.rowNo}.`,
    );
  };
  const digits = (s: unknown) => (typeof s === 'string' ? s.replace(/[\s.-]/g, '') : '');

  return (
    <Form<Values>
      form={form}
      layout="vertical"
      size="middle"
      disabled={busy}
      initialValues={{ ...line, cash: line.cash === null ? null : line.cash / 1000, transfer: line.transfer === null ? null : line.transfer / 1000, billId: line.bill?.id ?? null }}
      onFinish={(v) => void save(v)}
    >
      <Row gutter={12}>
        <Col xs={12} sm={8}>
          <Form.Item name="plate" label="Biển số" rules={[{ validator: async (_, v) => { if (digits(v) && !/^\d{4,5}$/.test(digits(v))) throw new Error('4 hoặc 5 số cuối'); } }]}>
            <Input inputMode="numeric" maxLength={12} />
          </Form.Item>
        </Col>
        <Col xs={12} sm={8}>
          <Form.Item name="phone" label="Số điện thoại" rules={[{ validator: async (_, v) => { if (digits(v) && !/^0[35789]\d{8}$/.test(digits(v))) throw new Error('10 số, bắt đầu bằng 0'); } }]}>
            <Input inputMode="tel" maxLength={16} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item name="bike" label="Loại xe">
            <Input maxLength={300} />
          </Form.Item>
        </Col>
        <Col xs={12} sm={8}>
          <Form.Item name="cash" label="Tiền mặt">
            <InputNumber {...money} />
          </Form.Item>
        </Col>
        <Col xs={12} sm={8}>
          <Form.Item name="transfer" label="Chuyển khoản">
            <InputNumber {...money} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item name="work" label="Công việc">
            <Input maxLength={300} />
          </Form.Item>
        </Col>
        {(bills.length > 0 || line.isBill) && (
          <Col span={24}>
            <Form.Item name="billId" label="Hóa đơn">
              <Select allowClear showSearch={foldSearch} placeholder={bills.length ? 'Không có hóa đơn' : 'Chưa có ảnh hóa đơn nào chờ ghép'} options={bills.map((b) => ({ value: b.id, label: billLabel(b) }))} onChange={(v: number | undefined) => form.setFieldValue('billId', v ?? null)} />
            </Form.Item>
          </Col>
        )}
      </Row>
      {bill && <BillView key={bill.id} bill={bill} onSaved={reload} />}
      <Space wrap style={{ marginTop: 4 }}>
        <Button type="primary" htmlType="submit" loading={busy}>
          Duyệt dòng này
        </Button>
        <Button
          danger
          onClick={() =>
            modal.confirm({
              title: `Bỏ dòng ${line.rowNo}?`,
              content: 'Dòng này sẽ không được tính vào doanh thu. Bấm nhầm thì mở lại được.',
              okText: 'Bỏ dòng',
              okButtonProps: { danger: true },
              cancelText: 'Huỷ',
              onOk: () => run(() => removeLine(line.id), `Đã bỏ dòng ${line.rowNo}.`),
            })
          }
        >
          Bỏ dòng
        </Button>
      </Space>
    </Form>
  );
}

/** The photo beside what was read from it, to compare. Amounts in thousands as on the paper, unless told otherwise. `onSaved` = it may be corrected here. */
export function BillView({ bill, amount = thousands, onSaved }: { bill: Bill; amount?: (n: number) => string; onSaved?: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const facts = [bill.date?.split('-').reverse().join('/'), bill.plate, bill.phone, bill.bike, bill.customerName].filter(Boolean).join(' · ');
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 12 }}>
      {bill.photoId !== null && <BillPhoto key={bill.photoId} photoId={bill.photoId} />}
      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
        <Typography.Text strong>Hóa đơn số {bill.serial ?? '?'}</Typography.Text>
        <div>{facts}</div>
        {editing && onSaved ? (
          <BillForm bill={bill} onClose={() => setEditing(false)} onSaved={onSaved} />
        ) : (
          <>
            <ul style={{ margin: '4px 0', paddingInlineStart: 18 }}>
              {bill.items.map((i) => (
                <li key={i.no}>
                  {i.work ?? <Typography.Text type="secondary">(không đọc được)</Typography.Text>}
                  {i.amount !== null && `: ${i.amount === 0 ? 'miễn phí' : amount(i.amount)}`}
                </li>
              ))}
            </ul>
            <div>Tổng: {bill.total === null ? '–' : amount(bill.total)}</div>
            {bill.notes && <Typography.Text type="secondary">Ghi chú: {bill.notes}</Typography.Text>}
            {onSaved && (
              <div>
                <a onClick={() => setEditing(true)}>Sửa hóa đơn</a>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Not a form element: it can sit inside the form of its line, and Enter must not approve that line. Prices in thousands, as on the paper. */
function BillForm({ bill, onClose, onSaved }: { bill: Bill; onClose: () => void; onSaved: () => Promise<void> }) {
  const { message } = App.useApp();
  const [items, setItems] = useState(() => bill.items.map((i) => ({ no: i.no, work: i.work ?? '', price: i.amount === null ? null : i.amount / 1000 })));
  const [notes, setNotes] = useState(bill.notes ?? '');
  const [busy, setBusy] = useState(false);
  const change = (no: number, to: { work?: string; price?: number | null }) => setItems((all) => all.map((i) => (i.no === no ? { ...i, ...to } : i)));

  async function save() {
    setBusy(true);
    try {
      await saveBill(bill.id, { items: items.map((i) => ({ no: i.no, work: i.work.trim() || null, amount: i.price === null ? null : i.price * 1000 })), notes: notes.trim() || null });
      message.success('Đã lưu hóa đơn.');
      onClose();
      await onSaved();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const noEnter = (e: { preventDefault: () => void }) => e.preventDefault();
  return (
    <Space orientation="vertical" size={8} style={{ width: '100%', marginTop: 4 }}>
      {items.map((i, n) => (
        <div key={i.no} style={{ display: 'flex', gap: 8 }}>
          <Input.TextArea aria-label={`Món ${n + 1}`} autoSize maxLength={1000} disabled={busy} placeholder="Chưa đọc được, xem ảnh và gõ lại" value={i.work} onPressEnter={noEnter} onChange={(e) => change(i.no, { work: e.target.value })} />
          <InputNumber {...money} suffix={undefined} style={{ width: 88, flexShrink: 0 }} aria-label={`Giá món ${n + 1}`} disabled={busy} placeholder="Giá" value={i.price} onPressEnter={noEnter} onChange={(v) => change(i.no, { price: v })} />
        </div>
      ))}
      <Input.TextArea aria-label="Ghi chú" autoSize maxLength={1000} disabled={busy} placeholder="Ghi chú" value={notes} onPressEnter={noEnter} onChange={(e) => setNotes(e.target.value)} />
      <div>
        {items.some((i) => i.price !== null) && <b>Tổng: {thousands(items.reduce((t, i) => t + (i.price ?? 0), 0) * 1000)}. </b>}
        <Typography.Text type="secondary">Giá tính bằng nghìn đồng, 0 = miễn phí.</Typography.Text>
      </div>
      <Space>
        <Button loading={busy} onClick={() => void save()}>
          Lưu hóa đơn
        </Button>
        <Button type="text" disabled={busy} onClick={onClose}>
          Huỷ
        </Button>
      </Space>
    </Space>
  );
}
