// "Mã khác": more codes for the same person or branch, e.g. the number a fingerprint machine uses. Saved at once.
import { useState } from 'react';
import { App, Button, Input, Popconfirm, Space, Tag, Typography } from 'antd';
import { addOtherCode, deleteOtherCode, rebuildError, retryText, type CodeKind, type OtherCode } from './catalog';

export function OtherCodes({ kind, targetId, codes, onChanged }: { kind: CodeKind; targetId: number; codes: OtherCode[]; onChanged: () => void }) {
  const { message } = App.useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<string>) {
    setBusy(true);
    try {
      message.success(await work(), 5);
      onChanged();
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setBusy(false);
    }
  }
  const add = () =>
    run(async () => {
      const { retry } = await addOtherCode({ kind, code: text.trim(), targetId });
      setText('');
      const failed = rebuildError(retry.summary);
      return [`Đã thêm mã ${text.trim()}.`, retryText(retry), failed && `Chưa tính lại được số liệu: ${failed}`].filter(Boolean).join(' ');
    });

  return (
    <div style={{ marginBottom: 24 }}>
      <Typography.Text>Mã khác</Typography.Text>
      <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
        Khi máy chấm công hoặc file dùng một mã khác cho {kind === 'staff' ? 'người' : 'chi nhánh'} này.
      </Typography.Paragraph>
      <Space wrap>
        {codes.map((c) => (
          <Popconfirm
            key={c.id}
            title={`Bỏ mã ${c.code}?`}
            description="Lượt chấm đã nhận vẫn giữ. Dữ liệu mới có mã này sẽ được hỏi lại ở trang Nhập chấm công."
            okText="Bỏ mã"
            cancelText="Huỷ"
            onConfirm={() => run(async () => (await deleteOtherCode(c.id), `Đã bỏ mã ${c.code}.`))}
          >
            <Tag closable onClose={(e) => e.preventDefault()} style={{ marginInlineEnd: 0, cursor: 'pointer' }}>
              {c.code}
            </Tag>
          </Popconfirm>
        ))}
        <Input size="small" style={{ width: 140 }} maxLength={30} placeholder="Ví dụ: 0012" value={text} onChange={(e) => setText(e.target.value)} onPressEnter={() => text.trim() && void add()} />
        <Button size="small" loading={busy} disabled={!text.trim()} onClick={() => void add()}>
          Thêm mã
        </Button>
      </Space>
    </div>
  );
}
