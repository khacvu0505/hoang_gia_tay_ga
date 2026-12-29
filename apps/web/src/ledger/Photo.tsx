// The original photo. A sổ thu is often photographed sideways, so it can be turned in place.
import { type ReactNode, useState } from 'react';
import { Button, Image, Spin, theme, Typography } from 'antd';
import { RotateRightOutlined, ZoomInOutlined } from '@ant-design/icons';
import { photoUrl } from './ledger';

export function PagePhoto({ photoId }: { photoId: number }) {
  const { token } = theme.useToken();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [turn, setTurn] = useState(0);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(false);
  if (failed) return <Typography.Text type="secondary">Không mở được ảnh. Hãy tải lại trang. Ảnh cũ trên Google Drive có thể đã bị xoá.</Typography.Text>;
  const side = turn % 180 !== 0;
  const ratio = size ? (side ? size.h / size.w : size.w / size.h) : 4 / 3;
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 8 }}>
        <Button size="small" icon={<RotateRightOutlined />} onClick={() => setTurn((t) => (t + 90) % 360)}>
          Xoay
        </Button>
        <Button size="small" icon={<ZoomInOutlined />} onClick={() => setZoom(true)}>
          Phóng to
        </Button>
      </div>
      <div style={{ position: 'relative', aspectRatio: ratio, overflow: 'hidden', borderRadius: token.borderRadiusLG, background: token.colorFillQuaternary }}>
        {!size && <Spin style={{ position: 'absolute', inset: 0, margin: 'auto', height: 32 }} />}
        <img
          src={photoUrl(photoId)}
          alt="Ảnh trang sổ thu"
          onError={() => setFailed(true)}
          onLoad={(e) => {
            const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
            setSize({ w, h });
            if (h > w) setTurn(90); // the table is wide: a tall photo was taken sideways
          }}
          // Turned a quarter, the picture's width runs along the box's height.
          style={{ position: 'absolute', top: '50%', left: '50%', width: side ? `${100 / ratio}%` : '100%', transform: `translate(-50%, -50%) rotate(${turn}deg)`, opacity: size ? 1 : 0 }}
        />
      </div>
      <Image src={photoUrl(photoId)} style={{ display: 'none' }} preview={{ open: zoom, onOpenChange: setZoom }} />
    </div>
  );
}

export function PhotoLink({ photoId, children }: { photoId: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    // Often inside a row that opens on click: a click here, or in the opened photo, must not reach that row.
    <span onClick={(e) => e.stopPropagation()}>
      <a onClick={() => setOpen(true)}>{children}</a>
      {open && <Image src={photoUrl(photoId)} style={{ display: 'none' }} preview={{ open, onOpenChange: setOpen }} />}
    </span>
  );
}

/** The hóa đơn photo, small; a click opens it large. An old one comes from Drive, which can be slow or away for a moment. */
export function BillPhoto({ photoId }: { photoId: number }) {
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>('loading');
  const [again, setAgain] = useState(0); // in the address, so that the browser really asks once more
  if (state === 'failed') {
    return (
      <span onClick={(e) => e.stopPropagation()} style={{ width: 180 }}>
        <Typography.Text type="secondary">Chưa mở được ảnh hóa đơn.</Typography.Text>{' '}
        <a
          onClick={() => {
            setAgain((n) => n + 1);
            setState('loading');
          }}
        >
          Thử lại
        </a>
      </span>
    );
  }
  return (
    <span onClick={(e) => e.stopPropagation()} style={{ position: 'relative', minHeight: state === 'loading' ? 120 : undefined }}>
      {state === 'loading' && <Spin style={{ position: 'absolute', inset: 0, margin: 'auto', height: 32 }} />}
      <Image
        src={`${photoUrl(photoId)}${again ? `?again=${again}` : ''}`}
        alt={state === 'ok' ? 'Ảnh hóa đơn' : ''}
        width={180}
        style={{ maxHeight: 240, objectFit: 'cover', objectPosition: 'top', borderRadius: 6 }}
        onLoad={() => setState('ok')}
        onError={() => setState('failed')}
      />
    </span>
  );
}
