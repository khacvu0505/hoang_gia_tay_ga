// Người dùng: the owner makes the accounts and passes on the first password. No e-mail, no sign-up.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, App, Button, Form, Input, Modal, Radio, Select, Space, Table, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { createUser, loadUsers, lockUser, resetPassword, ROLE_LABEL, updateUser, useMe, type NewPassword, type Role, type User } from '../auth/auth';
import { loadBranches, type Branch } from '../catalog/catalog';
import { foldSearch } from '../text';

export function UsersPage() {
  const me = useMe();
  const { message, modal } = App.useApp();
  const [users, setUsers] = useState<User[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [made, setMade] = useState<NewPassword | null>(null);

  const load = useCallback(async () => {
    try {
      const [u, b] = await Promise.all([loadUsers(), loadBranches()]);
      setUsers(u);
      setBranches(b);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);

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
  async function unlock(u: User) {
    try {
      await lockUser(u.id, false);
      message.success(`Đã mở khoá ${u.login}.`);
    } catch (e) {
      message.error((e as Error).message, 6);
    }
    await load();
  }

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <Typography.Title level={3} style={{ marginTop: 0, marginBottom: 4 }}>
            Người dùng
          </Typography.Title>
          <Typography.Text type="secondary">Trưởng cửa hàng chỉ thấy và chỉ sửa được cửa hàng của mình.</Typography.Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} disabled={loading || err !== null} onClick={() => setEditing('new')}>
          Thêm người
        </Button>
      </div>
      {err && <Alert type="error" showIcon title={`Không tải được: ${err}`} />}
      <Table<User>
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={users}
        pagination={{ defaultPageSize: 30, hideOnSinglePage: true, showSizeChanger: false }}
        columns={[
          // Two lines per person: fits a phone without scrolling sideways.
          { title: 'Người dùng', key: 'name', render: (_, u) => <TwoLines top={<>{u.name} {u.locked && <Tag color="red">Đã khoá</Tag>}</>} bottom={u.login} /> },
          {
            title: 'Vai trò',
            key: 'role',
            render: (_, u) => <TwoLines top={`${ROLE_LABEL[u.role]}${u.branch ? ` ${u.branch.code}` : ''}`} bottom={u.branch?.name ?? (u.role === 'owner' ? 'Tất cả cửa hàng' : 'Chưa chọn cửa hàng')} />,
          },
          {
            title: '',
            key: 'act',
            align: 'right',
            render: (_, u) => (
              <Space wrap size={[12, 4]} style={{ justifyContent: 'flex-end' }}>
                <a onClick={() => setEditing(u)}>Sửa</a>
                {/* For yourself: "Đổi mật khẩu" at the top right. */}
                {u.id !== me.id && <a onClick={() => reset(u)}>Đặt lại mật khẩu</a>}
                {u.id !== me.id && (u.locked ? <a onClick={() => void unlock(u)}>Mở khoá</a> : <a onClick={() => lock(u)}>Khoá</a>)}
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
          branches={branches}
          onClose={() => setEditing(null)}
          onSaved={(p) => {
            setEditing(null);
            setMade(p);
            void load();
          }}
        />
      )}
      {made && (
        <Modal open title="Gửi cho người dùng" footer={<Button type="primary" onClick={() => setMade(null)}>Xong</Button>} onCancel={() => setMade(null)}>
          <Typography.Paragraph>Tên đăng nhập: <b>{made.login}</b></Typography.Paragraph>
          <Typography.Paragraph>
            Mật khẩu: <Typography.Text strong copyable={{ text: `Tên đăng nhập: ${made.login}\nMật khẩu: ${made.password}`, tooltips: ['Chép cả tên và mật khẩu', 'Đã chép'] }}>{made.password}</Typography.Text>
          </Typography.Paragraph>
          <Alert type="warning" showIcon title="Mật khẩu chỉ hiện một lần này. Nếu quên, bấm Đặt lại mật khẩu." />
        </Modal>
      )}
    </Space>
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

type Values = { name: string; login: string; role: Role; branchId?: number };

function UserModal({ user, self, branches, onClose, onSaved }: { user: User | null; self: boolean; branches: Branch[]; onClose: () => void; onSaved: (made: NewPassword | null) => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [saving, setSaving] = useState(false);
  const role = Form.useWatch('role', form) ?? user?.role ?? 'manager';

  async function save() {
    const v = await form.validateFields();
    const body = { name: v.name, role: v.role, branchId: v.role === 'manager' ? (v.branchId ?? null) : null };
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
      <Form form={form} layout="vertical" requiredMark={false} initialValues={{ name: user?.name, role: user?.role ?? 'manager', branchId: user?.branch?.id }}>
        <Form.Item name="name" label="Họ tên" rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}>
          <Input maxLength={120} />
        </Form.Item>
        {!user && (
          <Form.Item
            name="login"
            label="Tên đăng nhập"
            extra="Chữ không dấu hoặc số, ví dụ: cn01. Lưu xong không đổi được."
            rules={[{ required: true, message: 'Nhập tên đăng nhập' }, { pattern: /^\s*[A-Za-z0-9][A-Za-z0-9._-]{2,29}\s*$/, message: 'Từ 3 đến 30 ký tự, chữ không dấu hoặc số, không có dấu cách' }]}
          >
            <Input autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </Form.Item>
        )}
        <Form.Item name="role" label="Vai trò" extra={self ? 'Bạn không đổi được vai trò của chính mình.' : undefined}>
          <Radio.Group optionType="button" buttonStyle="solid" disabled={self} options={[{ value: 'manager', label: ROLE_LABEL.manager }, { value: 'owner', label: ROLE_LABEL.owner }]} />
        </Form.Item>
        {role === 'manager' && (
          <Form.Item name="branchId" label="Cửa hàng" rules={[{ required: true, message: 'Chọn cửa hàng' }]}>
            <Select showSearch={foldSearch} placeholder="Gõ mã hoặc tên cửa hàng" options={branches.map((b) => ({ value: b.id, label: `${b.code} – ${b.name}` }))} />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}
