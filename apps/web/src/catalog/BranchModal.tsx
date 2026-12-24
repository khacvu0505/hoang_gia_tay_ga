// Add or rename one branch.
import { useState } from 'react';
import { App, Form, Input, Modal } from 'antd';
import { createBranch, rebuildError, renameBranch, retryText, type Branch } from './catalog';
import { OtherCodes } from './OtherCodes';

export type BranchTarget = { branch: Branch } | { branch: null; code?: string };

export function BranchModal({ target, onClose, onSaved }: { target: BranchTarget; onClose: () => void; onSaved: (close: boolean) => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ code: string; name: string }>();
  const [saving, setSaving] = useState(false);
  const old = target.branch;

  async function save() {
    const v = await form.validateFields();
    setSaving(true);
    try {
      if (old) {
        await renameBranch(old.id, v.name);
        message.success('Đã lưu tên chi nhánh.');
      } else {
        const { retry } = await createBranch(v);
        const failed = rebuildError(retry.summary);
        if (failed) message.warning(`Đã thêm chi nhánh, nhưng chưa tính lại được số liệu: ${failed}`, 8);
        else message.success(`Đã thêm chi nhánh ${v.code.trim()}. ${retryText(retry)}`, 5);
      }
      onSaved(true);
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open title={old ? `Sửa ${old.code}` : 'Thêm chi nhánh'} okText="Lưu" cancelText="Huỷ" confirmLoading={saving} onOk={() => void save()} onCancel={onClose}>
      <Form form={form} layout="vertical" requiredMark={false} initialValues={old ? { name: old.name } : { code: target.code }}>
        {!old && (
          <Form.Item name="code" label="Mã chi nhánh" extra="Đúng như mã trong file chấm công. Lưu xong không đổi được." rules={[{ required: true, whitespace: true, message: 'Nhập mã chi nhánh' }]}>
            <Input maxLength={30} placeholder="Ví dụ: CN23" disabled={target.code !== undefined} />
          </Form.Item>
        )}
        <Form.Item name="name" label="Tên chi nhánh" rules={[{ required: true, whitespace: true, message: 'Nhập tên chi nhánh' }]}>
          <Input maxLength={120} />
        </Form.Item>
      </Form>
      {old && <OtherCodes kind="branch" targetId={old.id} codes={old.aliases} onChanged={() => onSaved(false)} />}
    </Modal>
  );
}
