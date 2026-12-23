// "This code is that person" (or branch): saved for good, and the waiting rows are taken in.
import { useState } from 'react';
import { App, Modal, Select, Typography } from 'antd';
import { addOtherCode, rebuildError, retryText } from '../catalog/catalog';
import { foldSearch } from '../text';
import { aboutCode, type WaitingCode } from './questions';

type Props = { code: WaitingCode; options: { value: number; label: string }[]; onClose: () => void; onSaved: () => void };

export function LinkCodeModal({ code, options, onClose, onSaved }: Props) {
  const { message } = App.useApp();
  const [targetId, setTargetId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const what = code.kind === 'staff' ? 'nhân viên' : 'chi nhánh';

  async function save() {
    if (targetId === null) return;
    setSaving(true);
    try {
      const { retry } = await addOtherCode({ kind: code.kind, code: code.code, targetId });
      const failed = rebuildError(retry.summary);
      if (failed) message.warning(`Đã lưu, nhưng số liệu chưa được cập nhật: ${failed}`, 8);
      else message.success(`Đã nhớ mã ${code.code}. ${retryText(retry)}`, 5);
      onSaved();
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open title={`Mã ${code.code} là ${what} nào?`} okText="Lưu" cancelText="Huỷ" okButtonProps={{ disabled: targetId === null }} confirmLoading={saving} onOk={() => void save()} onCancel={onClose}>
      <Typography.Paragraph type="secondary">
        {aboutCode(code)}. Từ nay hệ thống tự hiểu mã này là {what} bạn chọn.
      </Typography.Paragraph>
      <Select showSearch={foldSearch} style={{ width: '100%' }} placeholder={`Gõ tên hoặc mã ${what}`} value={targetId} onChange={setTargetId} options={options} />
    </Modal>
  );
}
