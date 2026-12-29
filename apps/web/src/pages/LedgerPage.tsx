// Duyệt sổ thu: the lines the software was not sure of. Lines that match count by themselves; the ones here count once a person approves them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, App, Button, Card, Col, DatePicker, Row, Select, Space, Table, Tag, theme, Typography } from 'antd';
import { Page as Sheet, PageHead } from '../look/Look';
import { PageFrame, Room } from '../look/Waiting';
import { type PhoneColumn, phoneRows } from '../look/phoneRows';
import { ArrowLeftOutlined, CloudUploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api } from '../api';
import { go } from '../App';
import { linkOf } from '../customers/customers';
import { autoShown, autoText, confirmLines, dong, elsewhereText, hasTotals, inOrder, isClear, type Line, linesToShow, loadPage, loadPages, type LooseBill, moneyOf, newLine, nextWaiting, notes, type Page, pageReasons, plateText, type PageRow, type Pages, unprovedText, removeBill, removeLines, reopenBill, setPageDate, setPhotoKind, totals, untypePage } from '../ledger/ledger';
import { BillView, LineEditor } from '../ledger/LineEditor';
import { PagePhoto, PhotoLink } from '../ledger/Photo';
import { PhotoTrouble } from '../ledger/PhotoTrouble';
import { UnsurePhotos } from '../ledger/UnsurePhotos';
import { UploadPhotos } from '../ledger/UploadPhotos';
import { loadUploads, type Uploaded } from '../ledger/uploads';
import { addressOf, foldSearch, DAY_FORMATS } from '../text';
import { ledgerChanged } from '../todo';

const fmt = (d: string | null) => (d ? dayjs(d).format('DD/MM/YYYY') : 'chưa rõ ngày');
/** #/ledger?upload=1 opens the upload at once: the way here when Telegram has a problem. */
const wantsUpload = () => new URLSearchParams(window.location.hash.split('?')[1]).has('upload');
/** #/ledger?branch=CN07&page=12: the chosen branch stays while its pages are opened one after the other. */
function readLink() {
  const q = new URLSearchParams(window.location.hash.split('?')[1]);
  return { id: Number(q.get('page')) || null, branch: q.get('branch'), from: Number(q.get('from')) || null };
}
const toList = (branch: string | null) => go('ledger', branch ? `branch=${encodeURIComponent(branch)}` : '');
/** `from`: the page being approved, when another one is only opened to compare. */
const toPage = (id: number, branch: string | null, from?: number) => go('ledger', `${branch ? `branch=${encodeURIComponent(branch)}&` : ''}page=${id}${from ? `&from=${from}` : ''}`);

export function LedgerPage() {
  const [{ id, branch, from }, setLink] = useState(readLink);
  useEffect(() => {
    const on = () => setLink(readLink());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return id ? <Detail key={id} id={id} only={branch} from={from} /> : <List only={branch} />;
}

/** `only`: the code of the chosen branch. */
function List({ only }: { only: string | null }) {
  const { message, modal } = App.useApp();
  const [data, setData] = useState<Pages | null>(null);
  const [branches, setBranches] = useState<PageRow['branch'][]>([]);
  const [unread, setUnread] = useState<Uploaded[]>([]);
  const billsBox = useRef<HTMLDivElement>(null);
  const [upload, setUpload] = useState(wantsUpload);
  const [showRemoved, setShowRemoved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    void loadUploads().then((u) => setUnread(u.photos.filter((p) => p.state === 'failed' || p.state === 'unsure')), () => {}); // the list works without them
    return loadPages()
        .then((d) => {
          setData(d);
          setErr(null);
        })
        .catch((e: Error) => setErr(e.message));
  }, []);
  useEffect(() => void load(), [load]);
  useEffect(() => void api<PageRow['branch'][]>('/branches').then(setBranches, () => {}), []); // without them only the choice is missing

  const drop = (b: LooseBill) =>
    modal.confirm({
      title: `Bỏ hóa đơn số ${b.serial ?? '?'}?`,
      content: 'Chỉ bỏ khi ảnh gửi trùng hoặc gửi nhầm. Hóa đơn có khách trả tiền thì phải có trong sổ thu. Bỏ nhầm thì mở lại được ở cuối trang này.',
      okText: 'Bỏ hóa đơn',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await removeBill(b.id);
          message.success('Đã bỏ hóa đơn.');
        } catch (e) {
          message.error((e as Error).message);
        }
        ledgerChanged();
        await load();
      },
    });

  const reopen = async (b: LooseBill) => {
    try {
      await reopenBill(b.id);
      message.success(`Đã mở lại hóa đơn số ${b.serial ?? '?'}. Hóa đơn đang chờ ở mục "Hóa đơn chưa có trong sổ thu".`, 5);
    } catch (e) {
      message.error((e as Error).message);
    }
    ledgerChanged();
    await load();
  };

  const isPage = (b: LooseBill) =>
    modal.confirm({
      title: 'Ảnh này là trang sổ thu?',
      content: 'Phần mềm sẽ đọc lại ảnh như một trang sổ thu. Mất khoảng vài phút.',
      okText: 'Đúng, đọc lại',
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await setPhotoKind(b.photoId!, 'so_thu');
          message.success('Đã đổi, đang đọc lại ảnh.');
        } catch (e) {
          message.error((e as Error).message);
        }
        ledgerChanged();
        await load();
      },
    });

  const mine = (r: { branch: PageRow['branch'] }) => only === null || r.branch.code === only;
  const pages = inOrder(data?.pages ?? []).filter(mine);
  const bills = data?.bills.filter(mine) ?? [];
  const removed = data?.removedBills.filter(mine) ?? [];
  const photos = unread.filter((p) => p.state === 'failed').filter(mine);
  const unsure = unread.filter((p) => p.state === 'unsure').filter(mine);
  const branch = { phone: 'left' as const, title: 'Chi nhánh', key: 'branch', render: (_: unknown, r: { branch: PageRow['branch'] }) => <>{r.branch.code} <span className="hg-addr">{addressOf(r.branch.name)}</span></> };
  const billColumns: PhoneColumn<LooseBill>[] = [
    { phone: ['left', 'Hóa đơn số'], title: 'Số', key: 'no', render: (_, b) => b.serial ?? '?' },
    { phone: 'right', title: 'Ngày', key: 'date', render: (_, b) => fmt(b.date) },
    branch,
    { phone: ['left', 'Xe'], title: 'Biển số', key: 'plate', render: (_, b) => b.plate ?? '–' },
    { phone: 'left', title: 'Điện thoại', key: 'phone', render: (_, b) => b.phone ?? 'không có SĐT' },
    { phone: ['right', 'Tổng'], title: 'Tổng (đ)', key: 'total', align: 'right', render: (_, b) => dong(b.total) },
  ];
  return (
    <Sheet>
      <PageHead
        title="Duyệt sổ thu"
        actions={
          <Button icon={<CloudUploadOutlined />} onClick={() => setUpload(true)}>
            Tải ảnh lên
          </Button>
        }
      >
        Dòng khớp với hóa đơn thì tự tính tiền. Dòng lệch hoặc thiếu thì chờ duyệt.
      </PageHead>
      <PhotoTrouble onOpen={() => setUpload(true)} />
      {upload && (
        <UploadPhotos
          onChange={load}
          onClose={() => {
            setUpload(false);
            if (wantsUpload()) toList(null); // or a reload would open it again
          }}
        />
      )}
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}
      {photos.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={`${photos.length} ảnh phần mềm chưa đọc được: ${[...new Set(photos.map((p) => p.branch.code))].sort().join(', ')}`}
          description="Chi nhánh đã gửi ảnh. Mở ra để gõ tay, hoặc bỏ ảnh nếu đã có ảnh khác."
          action={<Button size="small" onClick={() => setUpload(true)}>Mở ảnh</Button>}
        />
      )}
      {/* The menu counts both, and the hóa đơn are far down. */}
      {bills.length > 0 && (
        <div>
          Đang chờ: {dong(pages.reduce((n, p) => n + p.draft, 0))} dòng sổ thu và{' '}
          <a onClick={() => billsBox.current?.scrollIntoView({ behavior: 'smooth' })}>{dong(only ? bills.length : data!.billsTotal)} hóa đơn chưa có trong sổ thu ›</a>
        </div>
      )}
      {!data && !err && branches.length === 0 && <Room w={360} h={36} />}
      {branches.length > 0 && (
        <Select<string>
          aria-label="Chi nhánh"
          style={{ width: '100%', maxWidth: 360 }}
          value={only ?? ''}
          onChange={(v) => toList(v || null)}
          showSearch={foldSearch}
          options={[{ value: '', label: 'Tất cả chi nhánh' }, ...branches.map((b) => ({ value: b.code, label: `${b.code} ${addressOf(b.name)}` }))]}
        />
      )}
      {unsure.length > 0 && <UnsurePhotos photos={unsure} reload={load} />}
      <Card size="small" title="Trang sổ thu" extra={<Typography.Text type="secondary">bấm để mở</Typography.Text>}>
        <Table<PageRow>
          size="small"
          rowKey="id"
          loading={!data && !err}
          dataSource={pages}
          pagination={{ defaultPageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
          locale={{ emptyText: 'Chưa có trang sổ thu nào' }}
          onRow={(p) => ({ onClick: () => toPage(p.id, only), style: { cursor: 'pointer' } })}
          {...phoneRows<PageRow>([
            { phone: 'left', title: 'Ngày', key: 'date', render: (_, p) => <a>{fmt(p.date)}</a> },
            branch,
            { phone: 'right', title: 'Trạng thái', key: 'todo', render: (_, p) => (p.draft ? <Tag color="warning">{p.draft} dòng chờ duyệt</Tag> : p.same ? <Tag>Trùng, đã bỏ qua</Tag> : p.byHand && !p.confirmed ? <Tag color="warning">Chưa gõ dòng nào</Tag> : <Tag>{p.byHand ? '✓ Đã chốt, gõ tay' : '✓ Đã chốt'}</Tag>) },
            { phone: ['right', 'Đã tính'], title: 'Đã tính (đ)', key: 'ok', align: 'right', render: (_, p) => dong(p.confirmedMoney) },
            { phone: ['right', 'Chờ duyệt'], title: 'Chờ duyệt (đ)', key: 'wait', align: 'right', render: (_, p) => (p.draftMoney ? dong(p.draftMoney) : '–') },
          ])}
        />
      </Card>
      {data && bills.length > 0 && (
        <Card ref={billsBox} size="small" title={`Hóa đơn chưa có trong sổ thu (${bills.length})`} extra={<Typography.Text type="secondary">bấm để xem ảnh</Typography.Text>}>
          <Typography.Paragraph type="secondary">Hóa đơn ở đây chưa được tính tiền. Muốn tính: mở trang sổ thu ngày đó, bấm vào dòng của khách rồi chọn hóa đơn này. Gửi trùng, gửi nhầm thì bấm Bỏ.{data.billsTotal > data.bills.length && ` Chỉ hiện ${dong(data.bills.length)} hóa đơn mới nhất trong ${dong(data.billsTotal)}${only ? ' của tất cả chi nhánh' : ''}.`}</Typography.Paragraph>
          <Table<LooseBill>
            size="small"
            rowKey="id"
            dataSource={bills}
            pagination={{ defaultPageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
            expandable={{ expandRowByClick: true, expandedRowRender: (b) => <BillView bill={b} onSaved={load} /> }}
            {...phoneRows<LooseBill>([
              ...billColumns,
              { phone: 'wide', title: '', key: 'act', align: 'right', render: (_, b) => (
                <Space size={12} onClick={(e) => e.stopPropagation()}>
                  {b.photoId !== null && <a onClick={() => isPage(b)}>Đây là sổ thu</a>}
                  <a onClick={() => drop(b)}>Bỏ</a>
                </Space>
              ) },
            ])}
          />
        </Card>
      )}
      {removed.length > 0 && !showRemoved && (
        <div>
          <a onClick={() => setShowRemoved(true)}>Xem hóa đơn đã bỏ ({removed.length}) ›</a>
        </div>
      )}
      {removed.length > 0 && showRemoved && (
        <Card size="small" title={`Hóa đơn đã bỏ (${removed.length})`} extra={<a onClick={() => setShowRemoved(false)}>Ẩn</a>}>
          <Table<LooseBill>
            size="small"
            rowKey="id"
            dataSource={removed}
            pagination={{ defaultPageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
            expandable={{ expandRowByClick: true, expandedRowRender: (b) => <BillView bill={b} /> }}
            {...phoneRows<LooseBill>([...billColumns, { phone: 'wide', title: '', key: 'act', align: 'right', render: (_, b) => <a onClick={(e) => (e.stopPropagation(), void reopen(b))}>Mở lại</a> }])}
          />
        </Card>
      )}
    </Sheet>
  );
}

function Detail({ id, only, from }: { id: number; only: string | null; from: number | null }) {
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const [page, setPage] = useState<Page | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      loadPage(id)
        .then((p) => {
          setPage(p);
          setErr(null);
          return p;
        })
        .catch((e: Error) => void setErr(e.message)),
    [id],
  );
  useEffect(() => void load(), [load]);

  const back = (
    <Button type="link" icon={<ArrowLeftOutlined />} style={{ paddingInline: 0 }} onClick={() => (from ? toPage(from, only) : toList(only))}>
      {from ? 'Quay lại trang đang duyệt' : only ? `Các trang sổ ${only}` : 'Tất cả trang sổ'}
    </Button>
  );
  if (err)
    return (
      <Space orientation="vertical">
        {back}
        <Alert type="error" showIcon title={`Không mở được trang sổ: ${err}`} />
      </Space>
    );
  if (!page) return <PageFrame page="ledger-page" above={back} title="Trang sổ thu" />;

  const after = async () => {
    ledgerChanged();
    const p = await load();
    setOpen((was) => {
      if (was === null || !p) return null;
      const lines = linesToShow(p);
      if (lines.some((l) => l.id === was && l.status === 'draft')) return was; // opened again, or only the day changed
      return lines.find((l) => l.status === 'draft' && !isClear(l))?.id ?? null; // settled: on to the next one that needs a look
    });
  };
  async function run<T>(work: () => Promise<T>, done: string | ((r: T) => string)) {
    setBusy(true);
    try {
      const r = await work();
      message.success(typeof done === 'string' ? done : done(r));
      await after();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const lines = linesToShow(page);
  const clear = lines.filter(isClear);
  const noPhoto = clear.filter((l) => l.reasons.includes('no_bill')).length;
  const wrong = totals(page).filter((t) => !t.same);
  const settled = page.lines.length > 0 && page.lines.every((l) => l.status !== 'draft');
  // Amber only when the software doubts a waiting line. A difference that comes from a person's own correction is not their mistake.
  const doubt = lines.some((l) => l.status === 'draft' && l.reasons.includes('page_total'));
  const dropped = settled && page.lines.every((l) => l.status === 'removed' && !l.reasons.includes('already'));
  const old = page.sentBefore;
  const oldName = old && `ngày ${fmt(old.date)}, gửi lúc ${dayjs(old.uploadedAt).format('HH:mm DD/MM/YYYY')}`;
  const openOld = () => toPage(old!.id, only, page.id);
  const warnings = pageReasons(lines, oldName);
  const approve = () =>
    modal.confirm({
      title: `Duyệt ${clear.length} dòng đọc rõ?`,
      content: (
        <>
          <div>
            <b>{dong(clear.reduce((t, l) => t + moneyOf(l), 0))}</b> đồng sẽ được tính vào ngày <b>{fmt(page.date)}</b>. Hãy xem ngày này có đúng với sổ không.
          </div>
          {page.elsewhere.map((e) => (
            <div key={`${e.branch}${e.pageId}`} style={{ marginTop: 8, color: token.colorWarningText }}>
              {elsewhereText(e)}
            </div>
          ))}
          {noPhoto > 0 && <div style={{ marginTop: 8 }}>{noPhoto} dòng chưa có ảnh hóa đơn. Tiền vẫn tính theo sổ thu.</div>}
        </>
      ),
      okText: 'Duyệt',
      cancelText: 'Xem lại',
      onOk: () => run(() => confirmLines(clear.map((l) => l.id)), `Đã duyệt ${clear.length} dòng.`),
    });

  const isBill = () =>
    modal.confirm({
      title: 'Ảnh này là hóa đơn?',
      content: 'Các dòng đã đọc từ ảnh này sẽ bỏ đi, phần mềm đọc lại ảnh như một hóa đơn. Mất khoảng vài phút.',
      okText: 'Đúng, đọc lại',
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await setPhotoKind(page.photoId, 'hoa_don');
          message.success('Đã đổi, đang đọc lại ảnh.');
          ledgerChanged();
          toList(only);
        } catch (e) {
          message.error((e as Error).message);
        }
      },
    });

  const twice = lines.filter((l) => l.status === 'draft' && l.reasons.includes('page_twice'));
  const dropAll = () =>
    modal.confirm({
      title: 'Bỏ cả trang này?',
      content: `${twice.length} dòng của trang này sẽ không được tính vào doanh thu. ${old ? `Trang ngày ${fmt(old.date)}` : 'Trang gửi trước'} vẫn giữ nguyên.`,
      okText: 'Bỏ cả trang',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: () => run(() => removeLines(twice.map((l) => l.id)), 'Đã bỏ cả trang.'),
    });
  const untype = async () => {
    try {
      await untypePage(page.id);
      message.success('Phần mềm sẽ đọc ảnh này.');
      ledgerChanged();
      toList(only);
    } catch (e) {
      message.error((e as Error).message);
    }
  };
  const next = newLine(page.lines);

  return (
    <Sheet>
      <PageHead
        above={back}
        title={
          <>
            Sổ thu {page.branch.code}, {fmt(page.date)}
          </>
        }
      >
        {page.branch.name}, ảnh gửi lúc {dayjs(page.uploadedAt).format('HH:mm DD/MM/YYYY')}
      </PageHead>
      {warnings.length > 0 && <Alert type="warning" showIcon title={warnings.length === 1 ? warnings[0] : 'Trang này cần xem lại'} description={warnings.length > 1 && warnings.map((w) => <div key={w}>{w}</div>)} action={twice.length > 0 && <Space orientation="vertical" size={6}>{old ? <Button size="small" block onClick={openOld}>Mở trang ngày {fmt(old.date)}</Button> : <Button size="small" block onClick={() => toList(page.branch.code)}>Xem các trang của {page.branch.code}</Button>}<Button size="small" block onClick={dropAll}>Bỏ cả trang</Button></Space>} />}

      {page.twin !== null && (
        <Alert
          type="warning"
          showIcon
          title="Ngày này đã có một trang sổ khác"
          description={
            <>
              Hãy <a onClick={() => toPage(page.twin!, only)}>mở trang kia</a> xem trước. Nếu cùng là một trang thì đừng gõ lại, tiền sẽ bị tính hai lần.
            </>
          }
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={11}>
          <Card size="small" title="Ảnh gốc" style={{ position: 'sticky', top: 16 }}>
            <PagePhoto photoId={page.photoId} />
            {page.lines.every((l) => l.status !== 'removed') && !(page.byHand && page.lines.length) && (
              <a style={{ display: 'inline-block', marginTop: 8 }} onClick={isBill}>
                Đây là hóa đơn, không phải sổ thu?
              </a>
            )}
          </Card>
        </Col>
        <Col xs={24} xl={13}>
          <Card size="small" title={page.byHand ? 'Gõ tay theo ảnh' : 'Phần mềm đọc được'}>
            <Space orientation="vertical" size={12} style={{ width: '100%' }}>
              <Space wrap>
                <span>Ngày của trang:</span>
                <DatePicker
                  aria-label="Ngày của trang sổ"
                  format={DAY_FORMATS}
                  allowClear={false}
                  disabled={busy}
                  value={page.date ? dayjs(page.date) : null}
                  disabledDate={(d) => d.isAfter(dayjs(), 'day')}
                  onChange={(d) => {
                    if (d) void run(() => setPageDate(page.id, d.format('YYYY-MM-DD')), (r) => (r.counted ? `Đã lưu ngày. ${r.counted} dòng khớp hóa đơn đã tự được tính.` : 'Đã lưu ngày của trang sổ.'));
                  }}
                />
              </Space>
              {old && !twice.length && (
                <div style={{ color: 'var(--ink2)' }}>
                  Trang gửi trước: <a onClick={openOld}>{oldName} ›</a>
                </div>
              )}
              {page.elsewhere.map((e) => (
                <div key={`${e.branch}${e.pageId}`} style={{ color: token.colorWarningText }}>
                  {elsewhereText(e)} {e.pageId !== null && <a onClick={() => toPage(e.pageId!, only, page.id)}>Xem trang của {e.branch} ›</a>}
                </div>
              ))}
              {page.byHand ? (
                page.lines.length > 0 && (
                  <div style={{ color: 'var(--ink2)' }}>
                    Đã gõ: tiền mặt <b>{dong(totals(page)[0].sum)}</b>, chuyển khoản <b>{dong(totals(page)[1].sum)}</b>. Gõ xong thì so với số tổng ghi trong sổ.
                  </div>
                )
              ) : dropped ? (
                <div style={{ color: 'var(--ink2)' }}>Đã bỏ cả trang này, không tính vào doanh thu. Bỏ nhầm thì bấm vào từng dòng để mở lại.</div>
              ) : !hasTotals(page) ? (
                <div style={{ color: 'var(--ink2)' }}>
                  Cộng các dòng: tiền mặt <b>{dong(totals(page)[0].sum)}</b>, chuyển khoản <b>{dong(totals(page)[1].sum)}</b>, tổng thu <b>{dong(totals(page)[2].sum)}</b>.
                  {unprovedText(lines, page.elsewhere) && <div style={{ marginTop: 6, color: token.colorWarningText }}>{unprovedText(lines, page.elsewhere)}</div>}
                </div>
              ) : wrong.length === 0 ? (
                <div style={{ color: 'var(--ink2)' }}>✓ Cộng khớp với sổ: {dong(page.written.income ?? totals(page)[2].sum)}</div>
              ) : (
                <table className="hg-am" style={{ color: doubt ? token.colorWarningText : 'var(--ink2)' }}>
                  <thead>
                    <tr>
                      <th>{doubt ? 'Cộng không khớp' : 'Khác tổng ghi trong sổ'}</th>
                      <th>Cộng được</th>
                      <th>Sổ ghi</th>
                      <th>Lệch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wrong.map((t) => (
                      <tr key={t.label}>
                        <td>{t.label}</td>
                        <td>{dong(t.sum)}</td>
                        <td>{dong(t.written)}</td>
                        <td>{t.written === null ? '–' : dong(Math.abs(t.sum - t.written))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {clear.length > 0 && (
                <Button type="primary" disabled={!page.date} loading={busy} onClick={approve}>
                  Duyệt {clear.length} dòng đọc rõ
                </Button>
              )}
              {settled && !page.byHand && <NextPage id={page.id} only={only} />}
              <Typography.Text type="secondary">
                {!page.byHand ? 'Tiền đã đổi ra đồng: sổ ghi 3.229 thì ở đây là 3.229.000. Bấm vào dòng để sửa.' : page.date ? 'Gõ tiền như trong sổ: gõ 3229 thì phần mềm hiểu là 3.229.000. Lưu dòng nào là tính tiền dòng đó, gõ hết là xong.' : 'Chọn ngày ghi trên trang sổ trước, rồi gõ từng dòng.'}
              </Typography.Text>
            </Space>
            {(!page.byHand || lines.length > 0) && <Table<Line>
              size="small"
              rowKey="id"
              dataSource={lines}
              pagination={false}
              style={{ marginTop: 8 }}
              expandable={{
                showExpandColumn: false,
                expandRowByClick: true,
                expandedRowKeys: open === null ? [] : [open],
                onExpand: (yes, l) => setOpen(yes ? l.id : null),
                expandedRowRender: (l) => <LineEditor key={`${l.id}-${l.status}`} line={l} pageDate={page.date} freeBills={page.freeBills} onDone={after} reload={async () => void (await load())} />,
              }}
              onRow={(l) => ({ style: { cursor: 'pointer', opacity: l.status === 'removed' ? 0.5 : 1 } })}
              {...phoneRows<Line>([
                { phone: ['left', 'Dòng'], title: '#', dataIndex: 'rowNo', width: 36 },
                {
                  phone: 'left',
                  title: 'Xe, khách',
                  key: 'who',
                  render: (_, l) => (
                    <>
                      <b>{l.plate ?? '–'}</b> {l.bike}
                      <br />
                      <span style={{ whiteSpace: 'nowrap' }}>{l.phone ?? 'không có SĐT'}</span>
                    </>
                  ),
                },
                {
                  phone: 'right',
                  title: 'Tiền',
                  key: 'money',
                  align: 'right',
                  render: (_, l) => (
                    <span style={{ whiteSpace: 'nowrap' }}>
                      {l.cash !== null && <div>TM {dong(l.cash)}</div>}
                      {l.transfer !== null && <div>CK {dong(l.transfer)}</div>}
                      {l.cash === null && l.transfer === null && '–'}
                    </span>
                  ),
                },
                { phone: 'wide', title: 'Việc, trạng thái', key: 'state', render: (_, l) => <State l={l} /> },
              ])}
            />}
            {page.byHand && page.date && (
              <div style={{ marginTop: 16 }}>
                <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Dòng {next.rowNo}</h3>
                <LineEditor key={next.rowNo} line={next} newOn={page.id} pageDate={page.date} freeBills={page.freeBills} onDone={after} reload={async () => void (await load())} />
                {/* Under the empty line: above it, it looks like the next step after the first line. */}
                {settled && <div style={{ marginTop: 20 }}><NextPage id={page.id} only={only} quiet /></div>}
              </div>
            )}
            {page.byHand && page.lines.length === 0 && (
              <a style={{ display: 'inline-block', marginTop: 12 }} onClick={() => void untype()}>
                Không gõ nữa, để phần mềm đọc
              </a>
            )}
          </Card>
        </Col>
      </Row>
    </Sheet>
  );
}

/** Where "Duyệt N dòng" was, once nothing waits here: on to the next page, without going back to the list. */
function NextPage({ id, only, quiet }: { id: number; only: string | null; /** Another button on the page is the main one. */ quiet?: boolean }) {
  const [next, setNext] = useState<PageRow | null | undefined>(undefined); // undefined = asking
  useEffect(() => void loadPages().then((d) => setNext(nextWaiting(d.pages, id, only)), () => {}), [id, only]);
  if (next === undefined) return null;
  if (next === null) return <div style={{ color: 'var(--ink2)' }}>✓ {only ?? 'Tất cả chi nhánh'}: không còn trang nào chờ duyệt.</div>;
  return (
    <Space wrap>
      <Button type={quiet ? 'default' : 'primary'} onClick={() => toPage(next.id, only)}>
        Trang chờ duyệt tiếp theo ›
      </Button>
      <Typography.Text type="secondary">
        {next.branch.code}, {fmt(next.date)}, {next.draft} dòng
      </Typography.Text>
    </Space>
  );
}

function State({ l }: { l: Line }) {
  const { token } = theme.useToken();
  const { look, know } = notes(l);
  return (
    // Long words may break, or the table gets wider than a phone.
    <div style={{ overflowWrap: 'anywhere' }}>
      <div>{l.work ?? (l.isBill ? 'Bill' : '')}</div>
      {l.status === 'confirmed' && <span style={{ color: 'var(--ink2)' }}>✓ Đã tính</span>}
      {l.status === 'removed' && <Typography.Text type="secondary">{l.reasons.includes('already') ? 'Đã có ở trang gửi trước, không tính lại' : 'Đã bỏ'}</Typography.Text>}
      {l.status === 'draft' && look.map((w) => <div key={w} style={{ color: token.colorWarningText }}>{w}</div>)}
      {l.status === 'draft' && know.map((w) => <div key={w} style={{ color: 'var(--ink2)' }}>{w}</div>)}
      {l.unsurePlate && <div style={{ color: token.colorWarningText }}>{plateText(l)}</div>}
      {l.status !== 'removed' && autoShown(l).map((a) => (
        <div key={a.on + a.what} style={{ color: 'var(--ink2)' }}>
          {autoText(a)}
        </div>
      ))}
      {l.bill && l.bill.photoId !== null && (
        <div>
          <PhotoLink photoId={l.bill.photoId}>Xem ảnh hóa đơn</PhotoLink>
        </div>
      )}
      {l.status === 'confirmed' && (l.customerId !== null || l.plate) && (
        <div>
          {/* The row opens on click: this link must not open it too. */}
          <a onClick={(e) => (e.stopPropagation(), go('customers', linkOf(l.customerId, l.plate)))}>Xem khách hàng</a>
        </div>
      )}
    </div>
  );
}
