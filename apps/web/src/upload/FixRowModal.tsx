// Fix one attendance row: pick the person, the time and Vào / Ra instead of typing codes. Mounted once per row, so it
// always starts from that row's own values.
import { useEffect, useState } from 'react';
import { App, DatePicker, Form, Modal, Radio, Select, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import { api, ApiError, REASON_LABEL } from '../api';
import { loadBranches, loadStaff, type Branch, type Staff } from '../catalog/catalog';
import { readTime, readType, showTime, showType } from '../plainText';
import { foldSearch, TIME_DAY_FORMATS } from '../text';

export type ErrorRow = {
  id: number;
  fileId: number;
  filename: string;
  rowNo: number;
  reason: string;
  reasonText: string;
  payload: Record<string, string>;
  status: 'open' | 'fixed' | 'ignored';
};
type Values = { staff?: string; branch?: string; time: Dayjs | null; type?: 'in' | 'out' };

/** The own code behind a code or another code of the same person / branch; undefined when nobody knows it. */
const ownCode = (list: { code: string; aliases: { code: string }[] }[], code: string | undefined) => {
  const c = code?.trim();
  return c ? (list.find((x) => x.code === c) ?? list.find((x) => x.aliases.some((a) => a.code === c)))?.code : undefined;
};

/** Only a day was chosen: the box then says 00:00, which nobody punches. */
const isMidnight = (t: Dayjs | null) => t?.format('HH:mm') === '00:00';

export function FixRowModal({ row, onClose, onSaved }: { row: ErrorRow; onClose: () => void; onSaved: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [lists, setLists] = useState<{ staff: Staff[]; branches: Branch[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const p = row.payload;

  useEffect(() => {
    let stale = false;
    Promise.all([loadStaff(), loadBranches()])
      .then(([staff, branches]) => {
        if (stale) return;
        setLists({ staff, branches });
        form.setFieldsValue({ staff: ownCode(staff, p.staff_code), branch: ownCode(branches, p.branch_code) });
      })
      .catch((e: Error) => !stale && message.error(`Không tải được danh sách nhân viên: ${e.message}`));
    return () => {
      stale = true;
    };
  }, [form, message, p]);

  async function save() {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const res = await api<{ status: 'fixed' | 'ignored'; summary: { from: string } | { error: string } | null }>(`/errors/${row.id}/fix`, {
        method: 'POST',
        json: { staff_code: v.staff, branch_code: v.branch ?? '', punch_time: v.time?.format('YYYY-MM-DD HH:mm:ss'), type: v.type },
      });
      if (res.status === 'ignored') message.info('Người này đã có lượt chấm đúng giờ đó rồi, nên dòng này được bỏ qua.', 6);
      else if (res.summary && 'error' in res.summary) message.warning(`Đã lưu, nhưng số liệu chưa được cập nhật: ${res.summary.error}`, 8);
      else message.success('Đã lưu. Số liệu ngày đó đã được cập nhật.');
      onSaved();
    } catch (e) {
      const reason = e instanceof ApiError ? e.body.reason : undefined;
      message.error(reason ? `Vẫn chưa đúng: ${REASON_LABEL[reason] ?? reason}` : (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const original = [p.staff_code, p.branch_code, showTime(p.punch_time), showType(p.type)].map((x) => x?.trim() || '(trống)').join(' · ');
  return (
    <Modal open title={row.reasonText} okText="Lưu" cancelText="Huỷ" okButtonProps={{ disabled: !lists }} confirmLoading={saving} onOk={() => void save()} onCancel={onClose}>
      <Typography.Paragraph type="secondary">
        Trong file ghi (dòng {row.rowNo}): {original}
      </Typography.Paragraph>
      <Form form={form} layout="vertical" requiredMark={false} initialValues={{ time: readTime(p.punch_time), type: readType(p.type) }}>
        <Form.Item name="staff" label="Nhân viên" rules={[{ required: true, message: 'Chọn nhân viên' }]}>
          <Select
            loading={!lists}
            showSearch={foldSearch}
            placeholder="Gõ tên hoặc mã"
            options={lists?.staff.map((s) => ({ value: s.code, label: `${s.code} – ${s.name} (${s.branch.code})` }))}
          />
        </Form.Item>
        <Form.Item name="branch" label="Chấm ở chi nhánh" extra="Để trống nếu chấm ở chi nhánh của người đó.">
          <Select
            allowClear
            loading={!lists}
            showSearch={foldSearch}
            placeholder="Chi nhánh của người đó"
            options={lists?.branches.map((b) => ({ value: b.code, label: `${b.code} – ${b.name}` }))}
          />
        </Form.Item>
        <Form.Item name="time" label="Giờ chấm" rules={[{ required: true, message: 'Chọn ngày và giờ' }, { validator: (_, v: Dayjs | null) => (v && isMidnight(v) && !isMidnight(readTime(p.punch_time)) ? Promise.reject(new Error('Chưa chọn giờ')) : Promise.resolve()) }]}>
          <DatePicker showTime={{ format: 'HH:mm' }} format={TIME_DAY_FORMATS} needConfirm={false} placeholder="Chọn ngày và giờ" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="type" label="Vào hay Ra" rules={[{ required: true, message: 'Chọn Vào hoặc Ra' }]}>
          <Radio.Group optionType="button" buttonStyle="solid" options={[{ value: 'in', label: 'Vào' }, { value: 'out', label: 'Ra' }]} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
