// Duyệt sổ thu: the lines the software was not sure of. Nothing here counts as revenue until a person approves it.
import { useCallback, useEffect, useState } from 'react';
import { Alert, App, Button, Card, Col, DatePicker, Row, Select, Space, Table, Tag, theme, Typography } from 'antd';
import { Loading, Page as Sheet, PageHead } from '../look/Look';
import { ArrowLeftOutlined, CloudUploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api } from '../api';
import { go } from '../App';
import { confirmLines, inOrder, isClear, type Line, lineReasons, linesToShow, loadPage, loadPages, type LooseBill, moneyOf, newLine, nextWaiting, type Page, type PageRow, type Pages, pageReasons, removeBill, removeLines, setPageDate, setPhotoKind, dong, totals, untypePage, waitText } from '../ledger/ledger';
import { BillView, LineEditor } from '../ledger/LineEditor';
import { PagePhoto, PhotoLink } from '../ledger/Photo';
import { PhotoTrouble } from '../ledger/PhotoTrouble';
import { UploadPhotos } from '../ledger/UploadPhotos';
import { addressOf, foldSearch } from '../text';
import { ledgerChanged } from '../todo';

const fmt = (d: string | null) => (d ? dayjs(d).format('DD/MM/YYYY') : 'chưa rõ ngày');
/** #/ledger?upload=1 opens the upload at once: the way here when Drive has a problem. */
const wantsUpload = () => new URLSearchParams(window.location.hash.split('?')[1]).has('upload');
/** #/ledger?branch=CN07&page=12: the chosen branch stays while its pages are opened one after the other. */
function readLink() {
  const q = new URLSearchParams(window.location.hash.split('?')[1]);
  return { id: Number(q.get('page')) || null, branch: q.get('branch') };
}
const toList = (branch: string | null) => go('ledger', branch ? `branch=${encodeURIComponent(branch)}` : '');
const toPage = (id: number, branch: string | null) => go('ledger', `${branch ? `branch=${encodeURIComponent(branch)}&` : ''}page=${id}`);

export function LedgerPage() {
  const [{ id, branch }, setLink] = useState(readLink);
  useEffect(() => {
    const on = () => setLink(readLink());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return id ? <Detail key={id} id={id} only={branch} /> : <List only={branch} />;
}

/** `only`: the code of the chosen branch. */
function List({ only }: { only: string | null }) {
  const { message, modal } = App.useApp();
  const [data, setData] = useState<Pages | null>(null);
  const [branches, setBranches] = useState<PageRow['branch'][]>([]);
  const [upload, setUpload] = useState(wantsUpload);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(
    () =>
      loadPages()
        .then((d) => {
          setData(d);
          setErr(null);
        })
        .catch((e: Error) => setErr(e.message)),
    [],
  );
  useEffect(() => void load(), [load]);
  useEffect(() => void api<PageRow['branch'][]>('/branches').then(setBranches, () => {}), []); // without them only the choice is missing

  const drop = (b: LooseBill) =>
    modal.confirm({
      title: `Bỏ hóa đơn số ${b.serial ?? '?'}?`,
      content: 'Chỉ bỏ khi ảnh gửi trùng hoặc gửi nhầm. Hóa đơn có khách trả tiền thì phải có trong sổ thu.',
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
  const branch = { title: 'Chi nhánh', key: 'branch', render: (_: unknown, r: { branch: PageRow['branch'] }) => <>{r.branch.code} <span className="hg-addr">{addressOf(r.branch.name)}</span></> };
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
        Những dòng phần mềm chưa chắc chắn. Chỉ dòng đã duyệt mới được tính tiền.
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
      <Card size="small" title="Trang sổ thu" extra={<Typography.Text type="secondary">bấm để mở</Typography.Text>}>
        <Table<PageRow>
          size="small"
          rowKey="id"
          loading={!data && !err}
          dataSource={pages}
          scroll={{ x: 'max-content' }}
          pagination={{ defaultPageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
          locale={{ emptyText: 'Chưa có trang sổ thu nào' }}
          onRow={(p) => ({ onClick: () => toPage(p.id, only), style: { cursor: 'pointer' } })}
          columns={[
            { title: 'Ngày', key: 'date', render: (_, p) => <a>{fmt(p.date)}</a> },
            branch,
            { title: 'Trạng thái', key: 'todo', render: (_, p) => (p.draft ? <Tag color="warning">{p.draft} dòng chờ duyệt</Tag> : p.same ? <Tag>Trùng, đã bỏ qua</Tag> : p.byHand && !p.confirmed ? <Tag color="warning">Chưa gõ dòng nào</Tag> : <Tag>{p.byHand ? '✓ Gõ tay' : '✓ Đã chốt'}</Tag>) },
            { title: 'Đã tính (đ)', key: 'ok', align: 'right', render: (_, p) => dong(p.confirmedMoney) },
            { title: 'Chờ duyệt (đ)', key: 'wait', align: 'right', render: (_, p) => (p.draftMoney ? dong(p.draftMoney) : '–') },
          ]}
        />
      </Card>
      {data && bills.length > 0 && (
        <Card size="small" title={`Hóa đơn chưa có trong sổ thu (${bills.length})`}>
          <Typography.Paragraph type="secondary">Mọi khoản thu đều phải ghi vào sổ thu. Mở trang sổ đúng ngày để ghép, hoặc bỏ nếu gửi trùng.{data.billsTotal > data.bills.length && ` Chỉ hiện ${dong(data.bills.length)} hóa đơn mới nhất trong ${dong(data.billsTotal)}${only ? ' của tất cả chi nhánh' : ''}.`}</Typography.Paragraph>
          <Table<LooseBill>
            size="small"
            rowKey="id"
            dataSource={bills}
            scroll={{ x: 'max-content' }}
            pagination={{ defaultPageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
            expandable={{ expandRowByClick: true, expandedRowRender: (b) => <BillView bill={b} onSaved={load} /> }}
            columns={[
              { title: 'Số', key: 'no', render: (_, b) => b.serial ?? '?' },
              { title: 'Ngày', key: 'date', render: (_, b) => fmt(b.date) },
              branch,
              { title: 'Biển số', key: 'plate', render: (_, b) => b.plate ?? '–' },
              { title: 'Điện thoại', key: 'phone', render: (_, b) => b.phone ?? '–' },
              { title: 'Tổng (đ)', key: 'total', align: 'right', render: (_, b) => dong(b.total) },
              { title: '', key: 'act', align: 'right', render: (_, b) => (
                <Space size={12} onClick={(e) => e.stopPropagation()}>
                  {b.photoId !== null && <a onClick={() => isPage(b)}>Đây là sổ thu</a>}
                  <a onClick={() => drop(b)}>Bỏ</a>
                </Space>
              ) },
            ]}
          />
        </Card>
      )}
    </Sheet>
  );
}

function Detail({ id, only }: { id: number; only: string | null }) {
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
    <Button type="link" icon={<ArrowLeftOutlined />} style={{ paddingInline: 0 }} onClick={() => toList(only)}>
      {only ? `Các trang sổ ${only}` : 'Tất cả trang sổ'}
    </Button>
  );
  if (err)
    return (
      <Space orientation="vertical">
        {back}
        <Alert type="error" showIcon title={`Không mở được trang sổ: ${err}`} />
      </Space>
    );
  if (!page) return <Loading />;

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
  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      message.success(done);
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
  const warnings = pageReasons(lines);
  const approve = () =>
    modal.confirm({
      title: `Duyệt ${clear.length} dòng đọc rõ?`,
      content: (
        <>
          <div>
            <b>{dong(clear.reduce((t, l) => t + moneyOf(l), 0))}</b> đồng sẽ được tính vào ngày <b>{fmt(page.date)}</b>. Hãy xem ngày này có đúng với sổ không.
          </div>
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
      content: `${twice.length} dòng của trang này sẽ không được tính vào doanh thu. Trang gửi trước vẫn giữ nguyên.`,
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
      {warnings.length > 0 && <Alert type="warning" showIcon title={warnings.length === 1 ? warnings[0] : 'Trang này cần xem lại'} description={warnings.length > 1 && warnings.map((w) => <div key={w}>{w}</div>)} action={twice.length > 0 && <Button size="small" onClick={dropAll}>Bỏ cả trang</Button>} />}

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
                  format="DD/MM/YYYY"
                  allowClear={false}
                  disabled={busy}
                  value={page.date ? dayjs(page.date) : null}
                  disabledDate={(d) => d.isAfter(dayjs(), 'day')}
                  onChange={(d) => {
                    if (d) void run(() => setPageDate(page.id, d.format('YYYY-MM-DD')), 'Đã lưu ngày của trang sổ.');
                  }}
                />
              </Space>
              {page.byHand ? (
                page.lines.length > 0 && (
                  <div style={{ color: 'var(--ink2)' }}>
                    Cộng các dòng đã gõ: <b>{dong(totals(page)[2].sum)}</b>. Gõ xong thì so với số tổng ghi trong sổ.
                  </div>
                )
              ) : wrong.length === 0 ? (
                <div style={{ color: 'var(--ink2)' }}>✓ Cộng khớp với sổ: {dong(page.written.income)}</div>
              ) : (
                <table className="hg-am" style={{ color: token.colorWarningText }}>
                  <thead>
                    <tr>
                      <th>Cộng không khớp</th>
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
              {page.lines.length > 0 && page.lines.every((l) => l.status !== 'draft') && <NextPage id={page.id} only={only} />}
              <Typography.Text type="secondary">
                {!page.byHand ? 'Tiền đã đổi ra đồng: sổ ghi 3.229 thì ở đây là 3.229.000. Bấm vào dòng để sửa.' : page.date ? 'Gõ tiền như trong sổ: gõ 3229 thì phần mềm hiểu là 3.229.000. Lưu dòng nào là tính tiền dòng đó.' : 'Chọn ngày ghi trên trang sổ trước, rồi gõ từng dòng.'}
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
                expandedRowRender: (l) => <LineEditor key={`${l.id}-${l.status}`} line={l} freeBills={page.freeBills} onDone={after} reload={async () => void (await load())} />,
              }}
              onRow={(l) => ({ style: { cursor: 'pointer', opacity: l.status === 'removed' ? 0.5 : 1 } })}
              columns={[
                { title: '#', dataIndex: 'rowNo', width: 36 },
                {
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
                  title: 'Tiền',
                  key: 'money',
                  align: 'right',
                  render: (_, l) => (
                    <span style={{ whiteSpace: 'nowrap' }}>
                      {l.cash !== null && <div>TM <br className="hg-only-phone" />{dong(l.cash)}</div>}
                      {l.transfer !== null && <div>CK <br className="hg-only-phone" />{dong(l.transfer)}</div>}
                      {l.cash === null && l.transfer === null && '–'}
                    </span>
                  ),
                },
                { title: 'Việc, trạng thái', key: 'state', render: (_, l) => <State l={l} /> },
              ]}
            />}
            {page.byHand && page.date && (
              <div style={{ marginTop: 16 }}>
                <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Dòng {next.rowNo}</h3>
                <LineEditor key={next.rowNo} line={next} newOn={page.id} freeBills={page.freeBills} onDone={after} reload={async () => void (await load())} />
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
function NextPage({ id, only }: { id: number; only: string | null }) {
  const [next, setNext] = useState<PageRow | null | undefined>(undefined); // undefined = asking
  useEffect(() => void loadPages().then((d) => setNext(nextWaiting(d.pages, id, only)), () => {}), [id, only]);
  if (next === undefined) return null;
  if (next === null) return <div style={{ color: 'var(--ink2)' }}>✓ {only ?? 'Tất cả chi nhánh'}: không còn trang nào chờ duyệt.</div>;
  return (
    <Space wrap>
      <Button type="primary" onClick={() => toPage(next.id, only)}>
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
  const why = lineReasons(l);
  return (
    // Long words may break, or the table gets wider than a phone.
    <div style={{ overflowWrap: 'anywhere' }}>
      <div>{l.work ?? (l.isBill ? 'Bill' : '')}</div>
      {l.status === 'confirmed' && <span style={{ color: 'var(--ink2)' }}>✓ Đã tính</span>}
      {l.status === 'removed' && <Typography.Text type="secondary">{l.reasons.includes('already') ? 'Đã có ở trang gửi trước, không tính lại' : 'Đã bỏ'}</Typography.Text>}
      {l.status === 'draft' && (why.length ? <span style={{ color: isClear(l) ? 'var(--ink2)' : token.colorWarningText }}>{why.join('. ')}</span> : <span style={{ color: token.colorWarningText }}>{waitText(l)}</span>)}
      {l.bill && l.bill.photoId !== null && (
        <div>
          <PhotoLink photoId={l.bill.photoId}>Xem ảnh hóa đơn</PhotoLink>
        </div>
      )}
      {l.customerId !== null && (
        <div>
          {/* The row opens on click: this link must not open it too. */}
          <a onClick={(e) => (e.stopPropagation(), go('customers', `id=${l.customerId}`))}>Xem khách hàng</a>
        </div>
      )}
    </div>
  );
}
