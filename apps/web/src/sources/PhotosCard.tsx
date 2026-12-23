// Sổ thu, hóa đơn: which Google Drive folder belongs to which branch, and whether photos are arriving.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, App, Button, Drawer, Grid, Input, Space, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { api } from '../api';
import { type PhotoKind, setPhotoKind } from '../ledger/ledger';
import { BillPhoto } from '../ledger/Photo';
import { ledgerChanged } from '../todo';

type Problem = { branch: string; file: string | null; why: string };
type Scan = { added: number; problems: Problem[] };
type Branch = { id: number; code: string; name: string; folderId: string | null; photos: number; lastAt: string | null };
type Unsure = { id: number; branch: string; filename: string; uploadedAt: string };
type Reading =
  | { on: false }
  | { on: true; running: boolean; problem: string | null; photos: number; read: number; failed: number; unsure: Unsure[]; confirmed: number; draft: number; spentUsd: number; limitUsd: number };
type Overview = { reading: Reading; configured: boolean; account: string | null; problem: string | null; last: (Scan & { at: string }) | null; branches: Branch[] };

const at = (d: string) => dayjs(d).format('HH:mm DD/MM/YYYY');

export function PhotosCard({ card }: { card: (status: ReactNode, body: ReactNode) => ReactNode }) {
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const wide = Grid.useBreakpoint().md;

  const load = useCallback(
    () =>
      api<Overview>('/photos/folders')
        .then((d) => {
          setData(d);
          setErr(null);
        })
        .catch((e: Error) => setErr(e.message)),
    [],
  );
  useEffect(() => void load(), [load]);
  // Reading goes on in the background on the server: look again until it is done.
  const running = data?.reading.on === true && data.reading.running;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load(), 5_000);
    return () => clearInterval(timer);
  }, [running, load]);
  // Every photo read can add lines to approve: the menu shows Duyệt sổ thu, and its number, without a reload.
  const readSoFar = data?.reading.on ? data.reading.read : 0;
  useEffect(() => {
    if (readSoFar) ledgerChanged();
  }, [readSoFar, running]);

  if (err) return card(null, `Không tải được: ${err}`);
  if (!data) return card(null, null);
  if (!data.configured) return card(<Tag>Chưa kết nối</Tag>, 'Sẽ đọc từ ảnh các chi nhánh gửi. Dòng đã duyệt được tính vào Kinh doanh.');

  const ready = data.branches.filter((b) => b.folderId).length;
  const photos = data.branches.reduce((n, b) => n + b.photos, 0);
  return (
    <>
      {card(
        data.problem ? <Tag color="warning">Lỗi kết nối</Tag> : ready ? <Tag>Đang nhận ảnh</Tag> : <Tag color="warning">Chưa chọn thư mục</Tag>,
        <>
          {data.problem ?? `${ready}/${data.branches.length} chi nhánh đã có thư mục, đã nhận ${photos} ảnh.`}
          <br />
          {readingText(data.reading)} Dòng đã duyệt được tính vào Kinh doanh. <a onClick={() => setOpen(true)}>Thư mục ảnh ›</a>
        </>,
      )}
      <Drawer open={open} onClose={() => setOpen(false)} title="Thư mục ảnh trên Google Drive" size={wide ? 760 : '100%'} destroyOnHidden>
        <Folders data={data} reload={load} />
      </Drawer>
    </>
  );
}

const count = (n: number) => n.toLocaleString('vi-VN');

function readingText(r: Reading): string {
  if (!r.on) return 'Chưa đọc nội dung ảnh.';
  if (r.running) return `Đang đọc ảnh: ${count(r.read)}/${count(r.photos)}.`;
  const ask = r.unsure.length ? ` ${count(r.unsure.length)} ảnh chưa rõ loại.` : '';
  return `Đã đọc ${count(r.read)}/${count(r.photos)} ảnh: ${count(r.confirmed)} dòng khớp, ${count(r.draft)} dòng chờ duyệt.${ask}`;
}

function ReadingStatus({ r }: { r: Extract<Reading, { on: true }> }) {
  const usd = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  return (
    <Alert
      type={r.problem || r.failed ? 'warning' : 'info'}
      showIcon
      title={readingText(r)}
      description={
        <>
          {r.problem && <div>{r.problem}</div>}
          {r.failed > 0 && <div>{count(r.failed)} ảnh không đọc được, cần chụp lại rõ hơn và gửi ảnh JPG.</div>}
          <div>
            Tiền đọc ảnh tháng này: khoảng {usd(r.spentUsd)} / {usd(r.limitUsd)} USD.
          </div>
        </>
      }
    />
  );
}

function Folders({ data, reload }: { data: Overview; reload: () => Promise<void> }) {
  const { message } = App.useApp();
  const [scanning, setScanning] = useState(false);
  const { last } = data;

  async function scan() {
    setScanning(true);
    try {
      const r = await api<Scan>('/photos/scan', { method: 'POST' });
      // "Không có ảnh mới" next to a folder that could not be read would hide the real reason.
      if (r.added) message.success(`Nhận thêm ${r.added} ảnh mới.`);
      else if (r.problems.length === 1) message.warning(`${r.problems[0].branch}: ${r.problems[0].why}`);
      else if (r.problems.length) message.warning(`Không nhận được ảnh mới, có ${r.problems.length} chỗ cần xem lại.`);
      else message.success('Không có ảnh mới.');
      await reload();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setScanning(false);
    }
  }

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        Mỗi chi nhánh <b>một thư mục</b>. Ảnh sổ thu và hóa đơn cứ để chung, phần mềm tự phân loại.
        {data.account && (
          <>
            {' '}
            Trên Drive, chia sẻ thư mục cho địa chỉ này với quyền <b>Người xem</b>, rồi dán link thư mục vào bảng dưới:
            <br />
            <Typography.Text code copyable style={{ wordBreak: 'break-all' }}>
              {data.account}
            </Typography.Text>
          </>
        )}
      </div>
      {data.problem && <Alert type="error" showIcon title={data.problem} />}
      {data.reading.on && <ReadingStatus r={data.reading} />}
      {data.reading.on && data.reading.unsure.length > 0 && <UnsurePhotos photos={data.reading.unsure} reload={reload} />}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography.Text type="secondary">
          Tự quét lúc 00:30 và 7:00 mỗi ngày. {last && `Lần gần nhất: ${at(last.at)}, thêm ${last.added} ảnh.`}
        </Typography.Text>
        <Button type="primary" loading={scanning} disabled={!data.branches.some((b) => b.folderId)} onClick={() => void scan()}>
          Quét ngay
        </Button>
      </div>
      {last && last.problems.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={`${last.problems.length} chỗ cần xem lại`}
          description={
            <ul style={{ margin: 0, paddingInlineStart: 18, maxHeight: 200, overflowY: 'auto' }}>
              {last.problems.map((p, i) => (
                <li key={i} style={{ wordBreak: 'break-word' }}>
                  <b>{p.branch}</b>
                  {p.file && ` · ${p.file}`}: {p.why}
                </li>
              ))}
            </ul>
          }
        />
      )}
      <Table<Branch>
        size="small"
        rowKey="id"
        dataSource={data.branches}
        pagination={false}
        scroll={{ x: 'max-content' }}
        columns={[
          { title: 'Chi nhánh', key: 'name', render: (_, b) => <BranchName b={b} /> },
          { title: 'Thư mục', key: 'folder', render: (_, b) => <FolderCell key={b.folderId} b={b} reload={reload} /> },
          { title: 'Số ảnh', dataIndex: 'photos', align: 'right' },
          { title: 'Ảnh mới nhất', key: 'last', render: (_, b) => (b.lastAt ? at(b.lastAt) : '–') },
        ]}
      />
    </Space>
  );
}

/** Photos the software would only be guessing at. One answer each, and it reads on. */
function UnsurePhotos({ photos, reload }: { photos: Unsure[]; reload: () => Promise<void> }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState<number | null>(null);

  async function say(id: number, kind: PhotoKind | 'skip') {
    setBusy(id);
    try {
      await setPhotoKind(id, kind);
      message.success(kind === 'skip' ? 'Đã bỏ qua ảnh.' : 'Đã lưu, đang đọc ảnh.');
      await reload();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Alert
      type="warning"
      title={`${count(photos.length)} ảnh chưa rõ loại, bạn chọn giúp`}
      description={
        <Space orientation="vertical" size={12} style={{ width: '100%', maxHeight: 420, overflowY: 'auto' }}>
          {photos.map((p) => (
            <div key={p.id} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ width: 180 }}>
                <BillPhoto photoId={p.id} />
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <b>{p.branch}</b> · gửi lúc {at(p.uploadedAt)}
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
      }
    />
  );
}

function BranchName({ b }: { b: Branch }) {
  return (
    <>
      <b>{b.code}</b>
      <br />
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {b.name.split(' · ').at(-1)}
      </Typography.Text>
    </>
  );
}

function FolderCell({ b, reload }: { b: Branch; reload: () => Promise<void> }) {
  const { message, modal } = App.useApp();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(value: string | null) {
    setBusy(true);
    try {
      await api(`/photos/folders/${b.id}`, { method: 'PUT', json: { link: value } });
      message.success(value ? `Đã nối thư mục cho ${b.code}.` : `Đã bỏ thư mục của ${b.code}.`);
      await reload();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (b.folderId)
    return (
      <Space size={12}>
        <a href={`https://drive.google.com/drive/folders/${b.folderId}`} target="_blank" rel="noreferrer">
          Mở trên Drive
        </a>
        <a
          onClick={() =>
            modal.confirm({
              title: `Bỏ thư mục của ${b.code}?`,
              content: 'Ảnh mới của chi nhánh này sẽ không được nhận nữa. Ảnh đã nhận vẫn giữ.',
              okText: 'Bỏ thư mục',
              cancelText: 'Huỷ',
              onOk: () => save(null),
            })
          }
        >
          Bỏ
        </a>
      </Space>
    );
  return (
    <Space.Compact>
      <Input aria-label={`Link thư mục của ${b.code}`} placeholder="Dán link thư mục" style={{ width: 190 }} value={link} onChange={(e) => setLink(e.target.value)} onPressEnter={() => link.trim() && !busy && void save(link)} />
      <Button loading={busy} disabled={!link.trim()} onClick={() => void save(link)}>
        Lưu
      </Button>
    </Space.Compact>
  );
}
