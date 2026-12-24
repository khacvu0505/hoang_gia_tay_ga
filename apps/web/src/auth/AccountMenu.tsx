// At the foot of the menu: who is logged in, change password, log out.
import { useState } from 'react';
import { App, Dropdown, Form, Input, Modal } from 'antd';
import { IcUser } from '../shell/icons';
import { loggedOut } from '../api';
import { changePassword, logout, ROLE_LABEL, useMe } from './auth';

export function AccountMenu({ compact }: { compact: boolean }) {
  const me = useMe();
  const { message } = App.useApp();
  const [changing, setChanging] = useState(false);

  async function leave() {
    try {
      await logout();
      loggedOut();
    } catch (e) {
      message.error(`Chưa đăng xuất được: ${(e as Error).message}`);
    }
  }
  return (
    <>
      <Dropdown
        trigger={['click']}
        menu={{
          items: [
            { type: 'group', label: me.name === ROLE_LABEL[me.role] ? me.name : `${me.name} · ${ROLE_LABEL[me.role]}` },
            { key: 'password', label: 'Đổi mật khẩu' },
            { key: 'logout', label: 'Đăng xuất' },
          ],
          onClick: (e) => (e.key === 'password' ? setChanging(true) : void leave()),
        }}
      >
        <button type="button" className={compact ? 'hg-b hg-sq-btn' : 'hg-b hg-it'} aria-label="Tài khoản" title={compact ? me.name : undefined}>
          <IcUser />
          {!compact && <span>{me.name}</span>}
        </button>
      </Dropdown>
      {changing && <PasswordModal onClose={() => setChanging(false)} />}
    </>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ oldPassword: string; newPassword: string }>();
  const [saving, setSaving] = useState(false);

  async function save() {
    const v = await form.validateFields();
    setSaving(true);
    try {
      await changePassword(v);
      message.success('Đã đổi mật khẩu.');
      onClose();
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal open title="Đổi mật khẩu" okText="Lưu" cancelText="Huỷ" confirmLoading={saving} onOk={() => void save()} onCancel={onClose}>
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item name="oldPassword" label="Mật khẩu hiện tại" rules={[{ required: true, message: 'Nhập mật khẩu hiện tại' }]}>
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item name="newPassword" label="Mật khẩu mới" extra="Ít nhất 8 ký tự. Bấm hình con mắt để xem lại." rules={[{ required: true, min: 8, message: 'Ít nhất 8 ký tự' }]}>
          <Input.Password autoComplete="new-password" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
