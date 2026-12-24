// Người dùng: the owner makes the accounts and passes on the first password. No e-mail, no sign-up.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, App, Button, Form, Input, Modal, Radio, Space, Table, Tag, Typography } from 'antd';
import { Page, PageHead } from '../look/Look';
import { PlusOutlined } from '@ant-design/icons';
import { createUser, loadUsers, lockUser, resetPassword, ROLE_LABEL, updateUser, useMe, type NewPassword, type Role, type User } from '../auth/auth';

export function UsersPage() {
  const me = useMe();
  const { message, modal } = App.useApp();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [made, setMade] = useState<NewPassword | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await loadUsers());
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function copy(m: NewPassword) {
    try {
      await navigator.clipboard.writeText(`Trang Hoàng Gia: ${window.location.origin}\nTên đăng nhập: ${m.login}\nMật khẩu: ${m.password}`);
      message.success('Đã chép. Dán vào Zalo để gửi.');
    } catch {
      message.error('Trình duyệt không cho chép. Hãy ghi lại ba dòng này.');
    }
  }

  const ask = (title: string, content: string, okText: string, work: () => Promise<void>) =>
    modal.confirm({
      title,
      content,
      okText,
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await work();
        } catch (e) {
          message.error((e as Error).message, 6);
        }
        await load();
      },
    });
  const reset = (u: User) => ask(`Đặt lại mật khẩu cho ${u.name}?`, 'Mật khẩu cũ sẽ không dùng được nữa.', 'Đặt lại', async () => setMade(await resetPassword(u.id)));
  const lock = (u: User) =>
    ask(`Khoá tài khoản của ${u.name}?`, 'Người này bị đăng xuất ngay và không vào được nữa. Bạn có thể mở khoá sau.', 'Khoá', async () => {
      await lockUser(u.id, true);
      message.success(`Đã khoá ${u.login}.`);
    });
  // Asked first: a locked account may be an old trưởng cửa hàng, who saw only one store.
  const unlock = (u: User) =>
    ask(`Mở khoá tài khoản của ${u.name}?`, `Người này sẽ đăng nhập lại được với vai trò ${ROLE_LABEL[u.role]} và thấy số liệu của tất cả chi nhánh, kể cả doanh thu.`, 'Mở khoá', async () => {
      await lockUser(u.id, false);
      message.success(`Đã mở khoá ${u.login}.`);
    });

  return (
    <Page>
      <PageHead
        title="Người dùng"
        actions={
          <Button type="primary" icon={<PlusOutlined />} disabled={loading || err !== null} onClick={() => setEditing('new')}>
          Thêm người
        </Button>
        }
      >
        Kế toán làm việc hằng ngày cho tất cả chi nhánh, không vào được phần cài đặt hệ thống.
      </PageHead>
      {err && <Alert type="error" showIcon title={`Không tải được: ${err}`} />}
      <Table<User>
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={users}
        pagination={{ defaultPageSize: 30, hideOnSinglePage: true, showSizeChanger: false }}
        columns={[
          // Two lines per person: fits a phone without scrolling sideways.
          { title: 'Người dùng', key: 'name', render: (_, u) => <TwoLines top={<>{u.name} {u.locked && <Tag color="warning">Đã khoá</Tag>}</>} bottom={u.login} /> },
          { title: 'Vai trò', key: 'role', render: (_, u) => ROLE_LABEL[u.role] },
          {
            title: '',
            key: 'act',
            align: 'right',
            render: (_, u) => (
              <Space wrap size={[12, 4]} style={{ justifyContent: 'flex-end' }}>
                <a onClick={() => setEditing(u)}>Sửa</a>
                {/* For yourself: "Đổi mật khẩu" at the top right. */}
                {u.id !== me.id && <a onClick={() => reset(u)}>Đặt lại mật khẩu</a>}
                {u.id !== me.id && (u.locked ? <a onClick={() => unlock(u)}>Mở khoá</a> : <a onClick={() => lock(u)}>Khoá</a>)}
              </Space>
            ),
          },
        ]}
      />
      {editing && (
        <UserModal
          key={editing === 'new' ? 'new' : editing.id}
          user={editing === 'new' ? null : editing}
          self={editing !== 'new' && editing.id === me.id}
          onClose={() => setEditing(null)}
          onSaved={(p) => {
            setEditing(null);
            setMade(p);
            void load();
          }}
        />
      )}
      {made && (
        <Modal open title="Gửi cho người dùng" footer={[<Button key="done" onClick={() => setMade(null)}>Xong</Button>, <Button key="copy" type="primary" onClick={() => void copy(made)}>Chép tin nhắn để gửi</Button>]} onCancel={() => setMade(null)}>
          <Typography.Paragraph>Địa chỉ trang: <b style={{ overflowWrap: 'anywhere' }}>{window.location.origin}</b></Typography.Paragraph>
          <Typography.Paragraph>Tên đăng nhập: <b>{made.login}</b></Typography.Paragraph>
          <Typography.Paragraph>
            Mật khẩu: <b>{made.password}</b>
          </Typography.Paragraph>
          <Alert type="warning" showIcon title="Mật khẩu chỉ hiện một lần này. Nếu quên, bấm Đặt lại mật khẩu." />
        </Modal>
      )}
    </Page>
  );
}

function TwoLines({ top, bottom }: { top: ReactNode; bottom: string }) {
  return (
    <>
      <div>{top}</div>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>{bottom}</Typography.Text>
    </>
  );
}

type Values = { name: string; login: string; role: Role };

function UserModal({ user, self, onClose, onSaved }: { user: User | null; self: boolean; onClose: () => void; onSaved: (made: NewPassword | null) => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [saving, setSaving] = useState(false);

  async function save() {
    const v = await form.validateFields();
    const body = { name: v.name, role: v.role };
    setSaving(true);
    try {
      const made = user ? (await updateUser(user.id, body), null) : await createUser({ ...body, login: v.login });
      if (user) message.success(`Đã lưu ${v.name.trim()}.`);
      onSaved(made);
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal open title={user ? `Sửa ${user.name}` : 'Thêm người dùng'} okText="Lưu" cancelText="Huỷ" confirmLoading={saving} onOk={() => void save()} onCancel={onClose}>
      <Form form={form} layout="vertical" requiredMark={false} initialValues={{ name: user?.name, role: user?.role ?? 'accountant' }}>
        <Form.Item name="name" label="Họ tên" rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}>
          <Input maxLength={120} />
        </Form.Item>
        {!user && (
          <Form.Item
            name="login"
            label="Tên đăng nhập"
            extra="Chữ không dấu hoặc số, ví dụ: ketoan. Lưu xong không đổi được."
            rules={[{ required: true, message: 'Nhập tên đăng nhập' }, { pattern: /^\s*[A-Za-z0-9][A-Za-z0-9._-]{2,29}\s*$/, message: 'Từ 3 đến 30 ký tự, chữ không dấu hoặc số, không có dấu cách' }]}
          >
            <Input autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </Form.Item>
        )}
        <Form.Item name="role" label="Vai trò" extra={self ? 'Bạn không đổi được vai trò của chính mình.' : undefined}>
          <Radio.Group optionType="button" buttonStyle="solid" disabled={self} options={[{ value: 'accountant', label: ROLE_LABEL.accountant }, { value: 'owner', label: ROLE_LABEL.owner }]} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
