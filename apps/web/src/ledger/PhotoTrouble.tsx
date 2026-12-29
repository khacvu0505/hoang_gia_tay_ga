// One line on Tổng quan and Duyệt sổ thu, only when the automatic way is broken. Nothing to see on a normal day.
import { useState } from 'react';
import { Alert, App, Button, Space } from 'antd';
import { go } from '../App';
import { mayOpen, useMe } from '../auth/auth';
import { ledgerChanged, usePhotoHealth } from '../todo';
import { troubleText } from './health';
import { readAgain } from './uploads';

export function PhotoTrouble({ onOpen }: { onOpen: () => void }) {
  const { message } = App.useApp();
  const { role } = useMe();
  const health = usePhotoHealth();
  const [busy, setBusy] = useState(false);
  const t = health && troubleText(health);
  if (!t) return null;

  async function again() {
    setBusy(true);
    try {
      await readAgain();
      message.success('Đang đọc lại.');
    } catch (e) {
      message.error((e as Error).message);
    }
    ledgerChanged(); // this line looks again too
    setBusy(false);
  }
  return (
    <Alert
      type="warning"
      showIcon
      title={t.title}
      description={t.hint}
      action={
        <Space orientation="vertical" size={6}>
          {!health.telegram && (
            <Button size="small" block loading={busy} onClick={() => void again()}>
              Đọc lại
            </Button>
          )}
          {health.telegram && mayOpen(role, 'sources') && (
            <Button size="small" block onClick={() => go('sources')}>
              Xem nhóm
            </Button>
          )}
          <Button size="small" block onClick={onOpen}>
            {health.telegram ? 'Tải ảnh lên' : 'Gõ tay'}
          </Button>
        </Space>
      }
    />
  );
}
