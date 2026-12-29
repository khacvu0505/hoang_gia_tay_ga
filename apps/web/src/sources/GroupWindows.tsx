// The two windows of Nhóm Telegram: which branch a new group belongs to, and the group of one branch.
import { useState } from 'react';
import { App, Button, Modal, Select } from 'antd';
import dayjs from 'dayjs';
import { addressOf, foldSearch } from '../text';
import { StateText } from './TelegramGroups';
import { fixText, linkGroup, stateOf, type Group, type GroupBranch } from './telegram';

export function LinkWindow({ group, branches, onClose, onSaved }: { group: Group; branches: GroupBranch[]; onClose: () => void; onSaved: () => Promise<void> }) {
  const { message } = App.useApp();
  const [branchId, setBranchId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try {
      await linkGroup(group.id, branchId);
      message.success(`Đã nối nhóm với ${branches.find((b) => b.id === branchId)?.code}. Bot sẽ báo trong nhóm.`, 5);
      await onSaved();
      onClose();
    } catch (e) {
      message.error((e as Error).message, 6);
      setSaving(false);
    }
  }
  return (
    <Modal open title={`Nhóm “${group.title}” của chi nhánh nào?`} okText="Nối nhóm" cancelText="Đóng" okButtonProps={{ disabled: branchId === null }} confirmLoading={saving} onOk={() => void save()} onCancel={onClose}>
      <div>
        Xem <b>địa chỉ</b> in trên hóa đơn. Số CN trên giấy có thể khác số CN trong phần mềm.
      </div>
      <div style={{ margin: '14px 0 6px', fontWeight: 600 }}>Chi nhánh</div>
      <Select<number> aria-label="Chi nhánh của nhóm" placeholder="Chọn chi nhánh" style={{ width: '100%' }} value={branchId} onChange={setBranchId} showSearch={foldSearch} options={branches.map((b) => ({ value: b.id, label: `${b.code} ${addressOf(b.name)}` }))} />
      <div className="tg-note" style={{ marginTop: 8 }}>
        Chỉ hiện chi nhánh chưa có nhóm. Ảnh gửi trước khi nối cần gửi lại.
      </div>
    </Modal>
  );
}

export function BranchWindow({ b, botName, onClose, onSaved }: { b: GroupBranch; botName: string | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const { message, modal } = App.useApp();
  const group = b.group;
  const unlink = () =>
    modal.confirm({
      title: `Bỏ nối nhóm của ${b.code}?`,
      content: 'Ảnh gửi vào nhóm này sẽ không được lưu nữa, đến khi nối lại. Ảnh đã nhận vẫn giữ.',
      okText: 'Bỏ nối',
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await linkGroup(group!.id, null);
          message.success(`Đã bỏ nối nhóm của ${b.code}.`);
          await onSaved();
          onClose();
        } catch (e) {
          message.error((e as Error).message, 6);
        }
      },
    });
  return (
    <Modal
      open
      title={`${b.code} · ${addressOf(b.name)}`}
      onCancel={onClose}
      footer={
        <>
          {group && <Button onClick={unlink}>Bỏ nối</Button>}
          <Button onClick={onClose}>Đóng</Button>
        </>
      }
    >
      <StateText s={stateOf(b)} />
      {group ? (
        <>
          {group.bot !== 'ok' && <div style={{ marginTop: 6 }}>{fixText(group.bot)}</div>}
          <dl className="tg-facts">
            <dt>Nhóm</dt>
            <dd>{group.title}</dd>
            <dt>Ảnh hôm nay</dt>
            <dd>{b.today}</dd>
            <dt>Ảnh mới nhất</dt>
            <dd>{b.lastAt ? dayjs(b.lastAt).format('HH:mm DD/MM/YYYY') : 'Chưa có'}</dd>
          </dl>
        </>
      ) : (
        <ol style={{ margin: '12px 0 0', paddingLeft: 20 }}>
          <li>Tạo một nhóm Telegram cho chi nhánh.</li>
          <li>Thêm bot {botName ? <b>@{botName}</b> : 'của phần mềm'} vào nhóm, đặt làm quản trị viên.</li>
          <li>Nhóm hiện ở mục Cần xử lý trên trang này, bấm Chọn chi nhánh.</li>
        </ol>
      )}
    </Modal>
  );
}
