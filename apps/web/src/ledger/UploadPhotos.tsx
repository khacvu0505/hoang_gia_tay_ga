// "Tải ảnh lên" on Duyệt sổ thu: for when the photos do not come in from Google Drive by themselves. The software sorts and reads them as usual.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, App, Button, Drawer, Grid, Select, Space, Typography, Upload } from 'antd';
import { CloudUploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api } from '../api';
import { go } from '../App';
import { useMe } from '../auth/auth';
import { foldSearch } from '../text';
import { ledgerChanged } from '../todo';
import { type PhotoKind, setPhotoKind, typePage } from './ledger';
import { PhotoLink } from './Photo';
import { isWaiting, loadUploads, mayType, PHOTO_TYPES, readAgain, refused, stateText, type Uploaded, type Uploads, uploadPhoto } from './uploads';

type Branch = { id: number; code: string; name: string };
const address = (name: string) => name.split(' · ').at(-1)!;

export function UploadPhotos({ onClose, onChange }: { onClose: () => void; onChange: () => void }) {
  const { message, modal } = App.useApp();
  const owner = useMe().role === 'owner';
  const wide = Grid.useBreakpoint().md;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branch, setBranch] = useState<number | null>(null);
  const [data, setData] = useState<Uploads | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState<{ done: number; all: number } | null>(null);
  const [notSent, setNotSent] = useState<{ name: string; why: string }[]>([]);

  const load = useCallback(
    () =>
      loadUploads()
        .then((u) => {
          setData(u);
          setErr(null);
        })
        .catch((e: Error) => setErr(e.message)),
    [],
  );
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (owner) api<Branch[]>('/branches').then(setBranches, (e: Error) => setErr(e.message));
  }, [owner]);
  // Reading goes on in the background on the server: look again until it is done.
  const waiting = data !== null && isWaiting(data);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void load(), 5_000);
    return () => clearInterval(timer);
  }, [waiting, load]);
  // The list behind this window, and the number in the menu, follow every photo that was read.
  const settled = data?.photos.filter((p) => p.state === 'page' || p.state === 'bill').length ?? null;
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (settled !== null && seen.current !== null && seen.current !== settled) {
      ledgerChanged();
      onChange();
    }
    seen.current = settled;
  }, [settled, onChange]);

  /** One after the other: a phone on a weak network would lose them all at once. */
  async function send(files: File[]) {
    const bad: { name: string; why: string }[] = [];
    let [added, known] = [0, 0];
    setNotSent([]);
    setSending({ done: 0, all: files.length });
    for (const [i, f] of files.entries()) {
      const why = refused(f);
      if (why) bad.push({ name: f.name, why });
      else
        try {
          if ((await uploadPhoto(f, owner ? branch : null)).added) added++;
          else known++;
        } catch (e) {
          bad.push({ name: f.name, why: (e as Error).message });
        }
      setSending({ done: i + 1, all: files.length });
    }
    setSending(null);
    setNotSent(bad);
    if (added) message.success(`Đã nhận ${added} ảnh.${known ? ` ${known} ảnh đã có từ trước.` : ''}`);
    else if (known) message.info(known === 1 ? 'Ảnh này đã có từ trước.' : `${known} ảnh này đã có từ trước.`);
    await load();
  }

  async function run(work: () => Promise<unknown>, done: string) {
    try {
      await work();
      message.success(done);
    } catch (e) {
      message.error((e as Error).message, 6);
    }
    ledgerChanged();
    onChange();
    await load();
  }
  const say = (p: Uploaded, kind: PhotoKind) => void run(() => setPhotoKind(p.id, kind), 'Đã lưu, đang đọc ảnh.');
  const openPage = (id: number) => {
    onClose();
    go('ledger', `page=${id}`);
  };
  async function type(p: Uploaded) {
    try {
      openPage((await typePage(p.id)).id);
    } catch (e) {
      message.error((e as Error).message, 6);
      await load();
    }
  }
  const drop = (p: Uploaded) =>
    modal.confirm({
      title: 'Bỏ ảnh này?',
      content: 'Dùng khi tải nhầm ảnh hoặc nhầm chi nhánh. Những gì phần mềm đọc từ ảnh cũng bỏ theo. Sau đó có thể tải lại vào đúng chi nhánh.',
      okText: 'Bỏ ảnh',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: () => run(() => setPhotoKind(p.id, 'skip'), 'Đã bỏ ảnh.'),
    });

  const locked = sending !== null || (owner && branch === null);
  return (
    <Drawer open onClose={onClose} title="Tải ảnh sổ thu, hóa đơn" size={wide ? 560 : '100%'} mask={{ closable: sending === null }}>
      <Space orientation="vertical" size={16} style={{ width: '100%' }}>
        <div>Dùng khi ảnh không tự về từ Google Drive. Sổ thu và hóa đơn cứ chọn chung, phần mềm tự phân loại.</div>
        {err && <Alert type="error" showIcon title={err} />}
        {data && !data.reading.on && <Alert type="warning" showIcon title="Phần đọc ảnh đang tắt" description="Ảnh vẫn được giữ lại, và sẽ được đọc khi bật. Cần số ngay thì bấm Gõ tay sổ thu ở dưới ảnh." />}
        {data?.reading.on && data.reading.problem && (
          <Alert
            type="warning"
            showIcon
            title={data.reading.problem}
            description="Cần số ngay thì bấm Gõ tay sổ thu ở dưới ảnh."
            action={
              <Button size="small" onClick={() => void run(readAgain, 'Đang đọc lại.')}>
                Thử đọc lại
              </Button>
            }
          />
        )}
        {owner && (
          <div>
            <div style={{ marginBottom: 6, fontWeight: 600 }}>Ảnh của chi nhánh nào?</div>
            <Select<number>
              aria-label="Chi nhánh của ảnh"
              placeholder="Chọn chi nhánh"
              style={{ width: '100%' }}
              value={branch}
              disabled={sending !== null}
              onChange={setBranch}
              showSearch={foldSearch}
              options={branches.map((b) => ({ value: b.id, label: `${b.code} ${address(b.name)}` }))}
            />
          </div>
        )}
        <Upload.Dragger
          accept={PHOTO_TYPES}
          multiple
          disabled={locked}
          showUploadList={false}
          beforeUpload={(f, all) => {
            if (f === all.at(-1)) void send(all); // called once per file; send them together
            return false;
          }}
        >
          <p className="ant-upload-drag-icon">
            <CloudUploadOutlined />
          </p>
          <p className="ant-upload-text">{sending ? `Đang gửi ${Math.min(sending.done + 1, sending.all)}/${sending.all} ảnh…` : owner && branch === null ? 'Hãy chọn chi nhánh trước' : 'Bấm vào đây để chọn ảnh'}</p>
          <p className="ant-upload-hint">Chọn được nhiều ảnh một lần. Ảnh JPG, PNG hoặc WEBP.</p>
        </Upload.Dragger>
        {notSent.length > 0 && (
          <Alert
            type="error"
            showIcon
            title={`${notSent.length} ảnh chưa gửi được`}
            description={notSent.map((n, i) => (
              <div key={i} style={{ overflowWrap: 'anywhere' }}>
                {n.name}: {n.why}
              </div>
            ))}
          />
        )}
        {data && data.photos.length > 0 && (
          <div>
            <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>Ảnh 7 ngày qua</h3>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {data.photos.map((p) => (
                <li key={p.id} style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
                  <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{stateText(p, data.reading.on)}</div>
                  <Typography.Text type="secondary">
                    {owner && `${p.branch.code} ${address(p.branch.name)}, `}gửi lúc {dayjs(p.uploadedAt).format('HH:mm DD/MM')}
                  </Typography.Text>
                  {p.state === 'unsure' && !owner && <div>Hãy nhờ chủ công ty chọn giúp.</div>}
                  <Space size={16} wrap style={{ display: 'flex', marginTop: 4 }}>
                    {p.state === 'unsure' && owner && (
                      <>
                        <a onClick={() => say(p, 'so_thu')}>Là sổ thu</a>
                        <a onClick={() => say(p, 'hoa_don')}>Là hóa đơn</a>
                      </>
                    )}
                    {p.pageId !== null && (
                      <a onClick={() => openPage(p.pageId!)}>Mở trang sổ</a>
                    )}
                    {mayType(p, data.reading) && <a onClick={() => void type(p)}>Gõ tay sổ thu</a>}
                    <PhotoLink photoId={p.id}>Xem ảnh</PhotoLink>
                    {owner && <a onClick={() => drop(p)}>Bỏ ảnh</a>}
                  </Space>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Space>
    </Drawer>
  );
}
