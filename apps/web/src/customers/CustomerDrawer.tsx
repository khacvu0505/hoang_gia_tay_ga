// One customer: who, which bikes, and every visit with its hóa đơn, newest first.
import { useCallback, useEffect, useState } from 'react';
import { Alert, App, Button, Card, Drawer, Empty, Form, Input, Space, Tag, Typography } from 'antd';
import { GhostRows } from '../look/Waiting';
import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { go } from '../App';
import { BillView } from '../ledger/LineEditor';
import { PhotoLink } from '../ledger/Photo';
import { ZaloChoice } from '../messages/ZaloChoice';
import { vndExact } from '../sales/sales';
import { BikeFields } from './BikeFields';
import { addBike, type Customer, deleteCustomer, linkOf, loadCustomer, phoneText, renameCustomer, type Visit } from './customers';

const fmt = (d: string | null) => (d ? dayjs(d).format('DD/MM/YYYY') : 'chưa rõ ngày');

export function CustomerDrawer({ link, onClose, onChanged }: { link: string | null; onClose: () => void; onChanged: () => void }) {
  const [shown, setShown] = useState(link); // keeps the content while the drawer slides away
  useEffect(() => {
    if (link !== null) setShown(link);
  }, [link]);
  return (
    <Drawer open={link !== null} onClose={onClose} size={640} title="Khách hàng" destroyOnHidden>
      {shown !== null && <Detail key={shown} link={shown} onClose={onClose} onChanged={onChanged} />}
    </Drawer>
  );
}

function Detail({ link, onClose, onChanged }: { link: string; onClose: () => void; onChanged: () => void }) {
  const { message, modal } = App.useApp();
  const [c, setC] = useState<Customer | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<'name' | 'bike' | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      loadCustomer(link)
        .then((x) => {
          setC(x);
          setErr(null);
        })
        .catch((e: Error) => setErr(e.message)),
    [link],
  );
  useEffect(() => void load(), [load]);

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      message.success(done);
      setEditing(null);
      await load();
      onChanged();
    } catch (e) {
      message.error((e as Error).message, 6);
    } finally {
      setBusy(false);
    }
  }

  if (err) return <Alert type="error" showIcon title={`Không mở được khách hàng: ${err}`} />;
  if (!c) return <GhostRows n={10} />;
  if (c.id === null) return <PlateOnly c={c} />;
  const { id, phone } = c;

  const remove = () =>
    modal.confirm({
      title: 'Xoá khách này?',
      content: 'Chỉ xoá khi nhập nhầm. Xoá rồi không lấy lại được.',
      okText: 'Xoá',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await deleteCustomer(id);
          message.success('Đã xoá khách hàng.');
          onChanged();
          onClose();
        } catch (e) {
          message.error((e as Error).message, 6);
          await load();
        }
      },
    });

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        {editing === 'name' ? (
          <Input.Search autoFocus aria-label="Tên khách" defaultValue={c.name ?? ''} maxLength={100} enterButton="Lưu" loading={busy} style={{ maxWidth: 360 }} onSearch={(v) => void run(() => renameCustomer(id, v), 'Đã lưu tên khách.')} />
        ) : (
          <Space size={4}>
            <Typography.Title level={4} style={{ margin: 0 }}>
              {c.name ?? 'Chưa có tên'}
            </Typography.Title>
            <Button type="text" size="small" icon={<EditOutlined />} aria-label="Sửa tên" title="Sửa tên" onClick={() => setEditing('name')} />
          </Space>
        )}
        <div style={{ fontSize: 16 }}>{phone && phoneText(phone)}</div>
        <Typography.Text type="secondary">{c.visits.length ? seen(c) : 'Chưa có lần ghé nào'}</Typography.Text>
      </div>

      <div>
        <Space size={6} wrap>
          <span>Xe:</span>
          {c.vehicles.map((v) => (
            <Tag key={v.id} style={{ marginInlineEnd: 0 }}>
              <b>{v.plate}</b> {v.bike}
            </Tag>
          ))}
          {!c.vehicles.length && <Typography.Text type="secondary">chưa có</Typography.Text>}
          {editing !== 'bike' && (
            <Button type="link" size="small" icon={<PlusOutlined />} onClick={() => setEditing('bike')}>
              Thêm xe
            </Button>
          )}
        </Space>
        <SamePlate c={c} />
        {editing === 'bike' && (
          <Form<{ plate: string; bike?: string }> layout="vertical" requiredMark={false} disabled={busy} style={{ marginTop: 12 }} onFinish={(v) => void run(() => addBike(id, v), 'Đã thêm xe.')}>
            <BikeFields required />
            <Space>
              <Button type="primary" htmlType="submit" loading={busy}>
                Lưu xe
              </Button>
              <Button onClick={() => setEditing(null)}>Huỷ</Button>
            </Space>
          </Form>
        )}
      </div>
      <ZaloChoice customerId={id} />

      <History c={c} />
      {!c.visits.length && (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Lịch sử tự có khi một dòng sổ thu của khách này được duyệt.">
          <Button danger type="link" onClick={remove}>
            Xoá khách nhập nhầm
          </Button>
        </Empty>
      )}
    </Space>
  );
}

const seen = (c: Customer) => `${c.visits.length} lần ghé · đã trả ${vndExact(c.paid)}`;

/** Visits without a phone: there is no person here to give a name or another bike, so it is only to look at. */
function PlateOnly({ c }: { c: Customer }) {
  const [v] = c.vehicles;
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Xe {v.plate}
        </Typography.Title>
        {v.bike && <div style={{ fontSize: 16 }}>{v.bike}</div>}
        <Typography.Text type="secondary">{seen(c)}</Typography.Text>
        <div>
          <Typography.Text type="secondary">Số điện thoại: không có. Tên: không có.</Typography.Text>
        </div>
        <SamePlate c={c} />
      </div>
      <Alert type="info" showIcon title="Gom theo biển số. Sổ chỉ ghi 4–5 số cuối nên có thể là hai xe khác nhau: xem loại xe và chi nhánh của từng lần." />
      <History c={c} />
    </Space>
  );
}

/** Other customers with the same plate digits: a link, never joined. */
const SamePlate = ({ c }: { c: Customer }) =>
  c.vehicles.flatMap((v) =>
    v.alsoAt.map((o) => (
      <div key={`${v.id}-${o.id}`} style={{ marginTop: 4 }}>
        <Typography.Text type="secondary">Biển số {v.plate} còn có ở {o.phone ? 'khách' : 'các'} </Typography.Text>
        <a onClick={() => go('customers', linkOf(o.id, v.plate))}>
          {o.phone ? [o.name, phoneText(o.phone)].filter(Boolean).join(', ') : 'lượt không có số điện thoại'}
          {o.bike && ` (${o.bike})`} ›
        </a>
      </div>
    )),
  );

const History = ({ c }: { c: Customer }) => (
  <>
    <Typography.Title level={5} style={{ margin: 0 }}>
      Lịch sử sửa xe
    </Typography.Title>
    {c.visits.map((v) => (
      <VisitCard key={v.id} v={v} />
    ))}
  </>
);

function VisitCard({ v }: { v: Visit }) {
  // The sổ thu only says "Bill" when there is a hóa đơn; the hóa đơn itself is shown below.
  const work = v.bill && v.work?.trim().toLowerCase() === 'bill' ? null : v.work;
  return (
    <Card
      size="small"
      title={
        <>
          {fmt(v.date)} · <span title={v.branch.name}>{v.branch.code}</span>{' '}
          {/* No photo of the sổ thu: loaded as sample data. */}
          {v.photoId === null && <Tag>mẫu</Tag>}
        </>
      }
      extra={<b>{vndExact(v.paid)}</b>}
    >
      <div style={{ overflowWrap: 'anywhere' }}>
        <Typography.Text type="secondary">{v.branch.name}</Typography.Text>
        <div>
          Xe <b>{v.plate ?? 'không rõ biển'}</b> {v.bike}
          {work && ` · ${work}`}
        </div>
        {v.bill && (
          <div style={{ marginTop: 12 }}>
            <BillView bill={v.bill} amount={vndExact} />
          </div>
        )}
        {v.photoId !== null && <PhotoLink photoId={v.photoId}>Xem ảnh sổ thu</PhotoLink>}
      </div>
    </Card>
  );
}
