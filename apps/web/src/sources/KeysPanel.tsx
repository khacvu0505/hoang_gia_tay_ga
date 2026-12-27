// Keys for machines and other software that send attendance by themselves.
import { useCallback, useEffect, useState } from 'react';
import { Alert, App, Button, Collapse, Input, Modal, Space, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { createKey, EXAMPLE, loadKeys, PUSH_URL, revokeKey, type ApiKey } from './sources';
import { phoneRows } from '../look/phoneRows';

const at = (d: string) => dayjs(d).format('HH:mm DD/MM/YYYY');

export function KeysPanel() {
  const { message, modal } = App.useApp();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ name: string; key: string } | null>(null);

  const load = useCallback(() => {
    loadKeys()
      .then(setKeys)
      .catch((e: Error) => message.error(`Không tải được danh sách khoá: ${e.message}`))
      .finally(() => setLoading(false));
  }, [message]);
  useEffect(load, [load]);

  async function create() {
    setBusy(true);
    try {
      setMade(await createKey(name.trim()));
      setNaming(false);
      setName('');
      load();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function revoke(k: ApiKey) {
    modal.confirm({
      title: `Tắt khoá "${k.name}"?`,
      content: 'Máy hoặc phần mềm đang dùng khoá này sẽ không gửi được nữa. Không bật lại được, phải tạo khoá mới.',
      okText: 'Tắt khoá',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await revokeKey(k.id);
          message.success('Đã tắt khoá.');
        } catch (e) {
          message.error((e as Error).message);
        }
        load();
      },
    });
  }

  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography.Text type="secondary">Mỗi máy hoặc phần mềm một khoá riêng, để khi cần chỉ tắt đúng khoá đó.</Typography.Text>
        <Button onClick={() => setNaming(true)}>Tạo khoá</Button>
      </div>
      <Table<ApiKey>
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={keys}
        pagination={{ defaultPageSize: 5, hideOnSinglePage: true, showSizeChanger: false }}
        locale={{ emptyText: 'Chưa có khoá nào' }}
        {...phoneRows<ApiKey>([
          { phone: 'left', title: 'Tên', dataIndex: 'name' },
          { phone: ['left', 'Khoá'], title: 'Khoá', key: 'key', render: (_, k) => <code>…{k.lastChars}</code> },
          { phone: ['wide', 'Tạo lúc'], title: 'Tạo lúc', key: 'at', render: (_, k) => at(k.createdAt) },
          { phone: ['wide', 'Dùng gần nhất'], title: 'Dùng gần nhất', key: 'used', render: (_, k) => (k.lastUsedAt ? at(k.lastUsedAt) : <Typography.Text type="secondary">chưa dùng</Typography.Text>) },
          { phone: 'right', title: '', key: 'act', align: 'right', render: (_, k) => (k.revokedAt ? <Tag style={{ marginInlineEnd: 0 }}>Đã tắt</Tag> : <a onClick={() => revoke(k)}>Tắt</a>) },
        ])}
      />
      <Collapse
        size="small"
        items={[
          {
            key: 'guide',
            label: 'Cách gửi',
            children: (
              <Space orientation="vertical" size={8} style={{ width: '100%' }}>
                <span>
                  Gửi <code>POST</code> tới <Typography.Text code copyable>{PUSH_URL}</Typography.Text>, tối đa 5.000 dòng mỗi lần. Giờ là giờ Việt Nam.
                </span>
                <span>
                  <code>type</code> là <code>in</code> hoặc <code>out</code>. <code>branch_code</code> bỏ trống được. Gửi lại dữ liệu cũ không sao: lượt chấm đã có không bị tính hai lần.
                </span>
                <Typography.Paragraph copyable={{ text: EXAMPLE }} style={{ marginBottom: 0 }}>
                  <pre style={{ margin: 0, overflowX: 'auto', fontSize: 12 }}>{EXAMPLE}</pre>
                </Typography.Paragraph>
              </Space>
            ),
          },
        ]}
      />

      <Modal open={naming} title="Tạo khoá" okText="Tạo" cancelText="Huỷ" okButtonProps={{ disabled: !name.trim() }} confirmLoading={busy} onOk={() => void create()} onCancel={() => setNaming(false)}>
        <Typography.Paragraph type="secondary">Đặt tên theo nơi sẽ dùng khoá.</Typography.Paragraph>
        <Input aria-label="Tên khoá" maxLength={60} placeholder="Ví dụ: Máy chấm công CN01" value={name} onChange={(e) => setName(e.target.value)} onPressEnter={() => name.trim() && !busy && void create()} />
      </Modal>
      <Modal
        open={made !== null}
        title={`Khoá "${made?.name ?? ''}"`}
        mask={{ closable: false }}
        onCancel={() => setMade(null)}
        footer={<Button type="primary" onClick={() => setMade(null)}>Tôi đã lưu khoá</Button>}
      >
        <Alert type="warning" showIcon title="Khoá chỉ hiện một lần. Sao chép và gửi cho kỹ thuật viên ngay." style={{ marginBottom: 12 }} />
        <Typography.Text code copyable style={{ wordBreak: 'break-all' }}>{made?.key}</Typography.Text>
      </Modal>
    </Space>
  );
}
