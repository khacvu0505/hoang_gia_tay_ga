// Photos that are perhaps a sổ thu, perhaps a hóa đơn: a person says which, and the software reads on.
import { useState } from 'react';
import { App, Button, Card, Space, Typography } from 'antd';
import dayjs from 'dayjs';
import { addressOf } from '../text';
import { ledgerChanged } from '../todo';
import { type PhotoKind, setPhotoKind } from './ledger';
import { BillPhoto } from './Photo';
import type { Uploaded } from './uploads';

export function UnsurePhotos({ photos, reload }: { photos: Uploaded[]; reload: () => Promise<void> }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState<number | null>(null);

  async function say(id: number, kind: PhotoKind | 'skip') {
    setBusy(id);
    try {
      await setPhotoKind(id, kind);
      message.success(kind === 'skip' ? 'Đã bỏ qua ảnh.' : 'Đã lưu, đang đọc ảnh. Mất khoảng vài phút.');
    } catch (e) {
      message.error((e as Error).message);
    }
    ledgerChanged();
    await reload();
    setBusy(null);
  }

  return (
    <Card size="small" title={`Ảnh chưa rõ loại (${photos.length})`}>
      <Typography.Paragraph type="secondary">Phần mềm không chắc ảnh là sổ thu hay hóa đơn. Bạn chọn giúp, phần mềm sẽ đọc tiếp. Ảnh gửi nhầm thì bấm Bỏ qua.</Typography.Paragraph>
      <Space orientation="vertical" size={12} style={{ width: '100%', maxHeight: 520, overflowY: 'auto' }}>
        {photos.map((p) => (
          <div key={p.id} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ width: 180 }}>
              <BillPhoto photoId={p.id} />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <b>{p.branch.code}</b> <span className="hg-addr">{addressOf(p.branch.name)}</span>
              <br />
              gửi lúc {dayjs(p.uploadedAt).format('HH:mm DD/MM/YYYY')}
              <Space wrap style={{ display: 'flex', marginTop: 8 }}>
                <Button disabled={busy !== null} onClick={() => void say(p.id, 'so_thu')}>
                  Sổ thu
                </Button>
                <Button disabled={busy !== null} onClick={() => void say(p.id, 'hoa_don')}>
                  Hóa đơn
                </Button>
                <Button type="text" disabled={busy !== null} onClick={() => void say(p.id, 'skip')}>
                  Bỏ qua
                </Button>
              </Space>
            </div>
          </div>
        ))}
      </Space>
    </Card>
  );
}
