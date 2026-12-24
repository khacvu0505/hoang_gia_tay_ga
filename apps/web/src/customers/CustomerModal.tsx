// Add a customer. Only the phone is needed; a phone that is already known opens that customer instead of making a second one.
import { useState } from 'react';
import { App, Form, Input, Modal } from 'antd';
import { BikeFields } from './BikeFields';
import { createCustomer, isPhone, type NewCustomer } from './customers';

export function CustomerModal({ phone, onClose, onSaved }: { phone: string; onClose: () => void; onSaved: (id: number) => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<NewCustomer>();
  const [saving, setSaving] = useState(false);

  async function save(v: NewCustomer) {
    setSaving(true);
    try {
      const { id, existed } = await createCustomer(v);
      if (existed) message.info('Số điện thoại này đã có khách. Đang mở khách cũ, chưa thay đổi gì.', 6);
      else message.success('Đã thêm khách hàng.');
      onSaved(id);
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open title="Thêm khách hàng" okText="Lưu" cancelText="Huỷ" confirmLoading={saving} onOk={form.submit} onCancel={onClose}>
      <Form<NewCustomer> form={form} layout="vertical" requiredMark={false} disabled={saving} initialValues={{ phone }} onFinish={(v) => void save(v)}>
        <Form.Item name="phone" label="Số điện thoại" extra="Mỗi số là một khách. Lưu xong không đổi được số." rules={[{ validator: async (_, v) => { if (!isPhone(v)) throw new Error('Số điện thoại cần đủ 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09'); } }]}>
          <Input inputMode="tel" maxLength={16} autoFocus />
        </Form.Item>
        <Form.Item name="name" label="Tên khách">
          <Input maxLength={100} placeholder="Không bắt buộc" />
        </Form.Item>
        <BikeFields />
        {/* Enter in any field saves. */}
        <button type="submit" hidden />
      </Form>
    </Modal>
  );
}
