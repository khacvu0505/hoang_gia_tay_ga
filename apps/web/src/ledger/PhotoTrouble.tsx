// One line on Tổng quan and Duyệt sổ thu, only when the automatic way is broken. Nothing to see on a normal day.
import { Alert, Button, Space } from 'antd';
import { useMe } from '../auth/auth';
import { useScan } from '../sources/ScanHistory';
import { usePhotoHealth } from '../todo';
import { troubleText } from './health';

export function PhotoTrouble({ onOpen }: { onOpen: () => void }) {
  const health = usePhotoHealth();
  const owner = useMe().role === 'owner';
  const { busy, scan } = useScan();
  const t = health && troubleText(health);
  if (!t) return null;
  return (
    <Alert
      type="warning"
      showIcon
      title={t.title}
      description={t.hint}
      action={
        <Space orientation="vertical" size={6}>
          {owner && (
            <Button size="small" block loading={busy} onClick={() => void scan()}>
              Quét lại
            </Button>
          )}
          <Button size="small" block onClick={onOpen}>
            {health.drive ? 'Tải ảnh lên' : 'Gõ tay'}
          </Button>
        </Space>
      }
    />
  );
}
