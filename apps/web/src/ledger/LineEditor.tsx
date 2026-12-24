// One line of the sổ thu, opened: correct what was read, join the right hóa đơn, then approve or leave it out.
import { useState } from 'react';
import { App, Button, Col, DatePicker, Form, Input, InputNumber, type InputNumberProps, Row, Select, Space, Typography } from 'antd';
import dayjs from 'dayjs';
import { DAY_FORMATS, foldSearch } from '../text';
import { addLine, type Bill, billFix, billLabel, confirmLine, dong, fullDong, type Line, type LineBody, removeLine, reopenLine, saveBill } from './ledger';
import { BillPhoto } from './Photo';

type Values = Omit<LineBody, 'cash' | 'transfer'> & { cash: number | null; transfer: number | null };

const money = {
  min: 0,
  max: 500_000_000,
  precision: 0,
  controls: false,
  suffix: 'đ',
  style: { width: '100%' },
  styles: { input: { textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' } }, // digits under digits
  formatter: (v: number | string | undefined) => `${v ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  parser: (v: string | undefined) => (v ? Number(v.replace(/\D/g, '')) : null) as number,
};

/** Amounts in đồng. "3229", as on the paper, becomes 3.229.000 when leaving the box. */
function MoneyInput({ value = null, onChange, ...rest }: Omit<InputNumberProps<number>, 'value' | 'onChange'> & { value?: number | null; onChange?: (v: number | null) => void }) {
  return <InputNumber<number> {...money} {...rest} value={value} onChange={onChange} onBlur={() => fullDong(value) !== value && onChange?.(fullDong(value))} />;
}

/** `reload` shows new data but keeps this line open, with what was typed. `newOn`: the page this line is typed for; it is not saved yet. */
export function LineEditor({ line, freeBills, pageDate, newOn, onDone, reload }: { line: Line; freeBills: Bill[]; pageDate: string | null; newOn?: number; onDone: () => Promise<void>; reload: () => Promise<void> }) {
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
        {line.bill && <BillView bill={line.bill} pageDate={pageDate} onSaved={reload} />}
        <Button loading={busy} onClick={() => void run(() => reopenLine(line.id), `Đã mở lại dòng ${line.rowNo}.`)}>
          Mở lại để sửa
        </Button>
      </Space>
    );

  const save = (v: Values) => {
    const clean = (s: string | null) => s?.trim() || null;
    const amount = (n: number | null) => fullDong(n) || null; // Enter approves without leaving the box
    const body = { plate: clean(v.plate), phone: clean(v.phone), bike: clean(v.bike), work: clean(v.work), cash: amount(v.cash), transfer: amount(v.transfer), billId: v.billId ?? null };
    return newOn === undefined ? run(() => confirmLine(line.id, { ...body, replaces: line.before?.id }), line.before ? 'Đã dùng số mới, bỏ số cũ.' : `Đã duyệt dòng ${line.rowNo}.`) : run(() => addLine(newOn, { ...body, rowNo: line.rowNo }), `Đã lưu dòng ${line.rowNo}.`);
  };
  const digits = (s: unknown) => (typeof s === 'string' ? s.replace(/[\s.-]/g, '') : '');

  return (
    <Form<Values>
      form={form}
      layout="vertical"
      size="middle"
      disabled={busy}
      initialValues={{ ...line, billId: line.bill?.id ?? null }}
      onFinish={(v) => void save(v)}
    >
      <Row gutter={12}>
        <Col xs={12} sm={8}>
          <Form.Item name="plate" label="Biển số" rules={[{ validator: async (_, v) => { if (digits(v) && !/^\d{4,5}$/.test(digits(v))) throw new Error('4 hoặc 5 số cuối'); } }]}>
            {/* From the second new line on: straight to typing. Not on the first, or a phone hides the photo behind its keyboard. */}
            <Input inputMode="numeric" maxLength={12} autoFocus={newOn !== undefined && line.rowNo > 1} />
          </Form.Item>
        </Col>
        <Col xs={12} sm={8}>
          <Form.Item name="phone" label="Số điện thoại" rules={[{ validator: async (_, v) => { if (digits(v) && !/^0[35789]\d{8}$/.test(digits(v))) throw new Error('10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09'); } }]}>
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
            <MoneyInput />
          </Form.Item>
        </Col>
        <Col xs={12} sm={8}>
          <Form.Item name="transfer" label="Chuyển khoản">
            <MoneyInput />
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
      {bill && <BillView key={bill.id} bill={bill} pageDate={pageDate} onSaved={reload} />}
      <Space wrap style={{ marginTop: 4 }}>
        <Button type="primary" htmlType="submit" loading={busy}>
          {line.before ? 'Dùng số mới' : newOn === undefined ? 'Duyệt dòng này' : `Lưu dòng ${line.rowNo}`}
        </Button>
        {line.before && <Button onClick={() => void run(() => removeLine(line.id), 'Đã giữ số cũ.')}>Giữ số cũ</Button>}
        {newOn === undefined && !line.before && <Button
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
        </Button>}
      </Space>
    </Form>
  );
}

/** The photo beside what was read from it, to compare. Amounts in đồng. `onSaved` = it may be corrected here. `pageDate`: the day of the sổ thu page it is shown on. */
export function BillView({ bill, amount = dong, pageDate = null, onSaved }: { bill: Bill; amount?: (n: number) => string; pageDate?: string | null; onSaved?: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const facts = [bill.date?.split('-').reverse().join('/'), bill.plate, bill.phone, bill.bike, bill.customerName].filter(Boolean).join(' · ');
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 12 }}>
      {bill.photoId !== null && <BillPhoto key={bill.photoId} photoId={bill.photoId} />}
      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
        <Typography.Text strong>Hóa đơn số {bill.serial ?? '?'}</Typography.Text>
        <div>{facts}</div>
        {editing && onSaved ? (
          <BillForm bill={bill} pageDate={pageDate} onClose={() => setEditing(false)} onSaved={onSaved} />
        ) : (
          <>
            <table className="hg-am">
              <tbody>
                {bill.items.map((i) => (
                  <tr key={i.no}>
                    <td>{i.work ?? <Typography.Text type="secondary">(không đọc được)</Typography.Text>}</td>
                    <td>{i.amount === null ? '–' : i.amount === 0 ? 'miễn phí' : amount(i.amount)}</td>
                  </tr>
                ))}
                <tr className="sum">
                  <td>Tổng</td>
                  <td>{bill.total === null ? '–' : amount(bill.total)}</td>
                </tr>
              </tbody>
            </table>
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

/** Not a form element: it can sit inside the form of its line, and Enter must not approve that line. Prices in đồng. */
function BillForm({ bill, pageDate, onClose, onSaved }: { bill: Bill; pageDate: string | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const { message } = App.useApp();
  const [items, setItems] = useState(() => bill.items.map((i) => ({ no: i.no, work: i.work ?? '', price: i.amount })));
  const [notes, setNotes] = useState(bill.notes ?? '');
  const [date, setDate] = useState(bill.date);
  const [plate, setPlate] = useState(bill.plate ?? '');
  const [busy, setBusy] = useState(false);
  const change = (no: number, to: { work?: string; price?: number | null }) => setItems((all) => all.map((i) => (i.no === no ? { ...i, ...to } : i)));

  async function save() {
    const fix = billFix(bill, date, plate);
    if (typeof fix === 'string') return void message.error(fix);
    setBusy(true);
    try {
      await saveBill(bill.id, { ...fix, items: items.map((i) => ({ no: i.no, work: i.work.trim() || null, amount: fullDong(i.price) })), notes: notes.trim() || null });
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
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}>
        {/* Opens on the month of the page, not on the month that was read: that one is often the mistake (12/2016), and a day picked there is wrong too. */}
        <DatePicker aria-label="Ngày trên hóa đơn" style={{ flex: '1 1 130px' }} format={DAY_FORMATS} placeholder="Ngày" disabled={busy} value={date ? dayjs(date) : null} disabledDate={(d) => d.isAfter(dayjs(), 'day') || d.isBefore(dayjs().subtract(1, 'year'), 'day')} defaultPickerValue={dayjs(pageDate ?? undefined)} onChange={(d) => setDate(d ? d.format('YYYY-MM-DD') : null)} />
        <Input aria-label="Biển số trên hóa đơn" style={{ flex: '1 1 110px', width: 110 }} inputMode="numeric" maxLength={12} placeholder="Biển số" disabled={busy} value={plate} onChange={(e) => setPlate(e.target.value)} />
      </div>
      {pageDate && date !== pageDate && (
        <Button size="small" disabled={busy} onClick={() => setDate(pageDate)}>
          Dùng ngày của trang sổ: {dayjs(pageDate).format('DD/MM/YYYY')}
        </Button>
      )}
      {items.map((i, n) => (
        <div key={i.no} style={{ display: 'flex', gap: 8 }}>
          <Input.TextArea aria-label={`Món ${n + 1}`} autoSize maxLength={1000} disabled={busy} placeholder="Chưa đọc được, xem ảnh và gõ lại" value={i.work} onPressEnter={noEnter} onChange={(e) => change(i.no, { work: e.target.value })} />
          <MoneyInput suffix={undefined} style={{ width: 116, flexShrink: 0 }} aria-label={`Giá món ${n + 1}`} disabled={busy} placeholder="Giá" value={i.price} onPressEnter={noEnter} onChange={(v) => change(i.no, { price: v })} />
        </div>
      ))}
      {items.some((i) => i.price !== null) && (
        <b style={{ display: 'flex', justifyContent: 'space-between', padding: '0 12px', fontVariantNumeric: 'tabular-nums' }}>
          <span>Tổng</span>
          <span>{dong(items.reduce((t, i) => t + (fullDong(i.price) ?? 0), 0))}</span>
        </b>
      )}
      <Input.TextArea aria-label="Ghi chú" autoSize maxLength={1000} disabled={busy} placeholder="Ghi chú" value={notes} onPressEnter={noEnter} onChange={(e) => setNotes(e.target.value)} />
      <Typography.Text type="secondary">Giá tính bằng đồng, 0 = miễn phí.</Typography.Text>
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
