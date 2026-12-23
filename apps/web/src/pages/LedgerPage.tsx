// Duyệt sổ thu: the lines the software was not sure of. Nothing here counts as revenue until a person approves it.
import { useCallback, useEffect, useState } from 'react';
import { Alert, App, Button, Card, Col, DatePicker, Row, Space, Table, Tag, theme, Typography } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { go } from '../App';
import { mayOpen, useMe } from '../auth/auth';
import { confirmLines, type Line, lineReasons, loadPage, loadPages, type LooseBill, moneyOf, onlyDate, type Page, type PageRow, pageReasons, removeBill, setPageDate, setPhotoKind, thousands, totals, waitText } from '../ledger/ledger';
import { BillView, LineEditor } from '../ledger/LineEditor';
import { PagePhoto, PhotoLink } from '../ledger/Photo';
import { ledgerChanged } from '../todo';

const fmt = (d: string | null) => (d ? dayjs(d).format('DD/MM/YYYY') : 'chưa rõ ngày');
const readId = () => Number(new URLSearchParams(window.location.hash.split('?')[1]).get('page')) || null;

export function LedgerPage() {
  const [id, setId] = useState(readId);
  useEffect(() => {
    const on = () => setId(readId());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return id ? <Detail key={id} id={id} /> : <List />;
}

function List() {
  const { message, modal } = App.useApp();
  const owner = useMe().role === 'owner';
  const [data, setData] = useState<{ pages: PageRow[]; bills: LooseBill[] } | null>(null);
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

  const pages = [...(data?.pages ?? [])].sort((a, b) => Number(b.draft > 0) - Number(a.draft > 0) || (b.date ?? '').localeCompare(a.date ?? '') || b.id - a.id);
  const branch = { title: 'Chi nhánh', key: 'branch', render: (_: unknown, r: { branch: PageRow['branch'] }) => <span title={r.branch.name}>{r.branch.code}</span> };
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3} style={{ marginTop: 0, marginBottom: 4 }}>
          Duyệt sổ thu
        </Typography.Title>
        <Typography.Text type="secondary">Những dòng phần mềm chưa chắc chắn. Chỉ dòng đã duyệt mới được tính tiền.</Typography.Text>
      </div>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}
      <Card size="small" title="Trang sổ thu" extra={<Typography.Text type="secondary">bấm để mở</Typography.Text>}>
        <Table<PageRow>
          size="small"
          rowKey="id"
          loading={!data && !err}
          dataSource={pages}
          scroll={{ x: 'max-content' }}
          pagination={{ defaultPageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
          locale={{ emptyText: 'Chưa có trang sổ thu nào' }}
          onRow={(p) => ({ onClick: () => go('ledger', `page=${p.id}`), style: { cursor: 'pointer' } })}
          columns={[
            { title: 'Ngày', key: 'date', render: (_, p) => <a>{fmt(p.date)}</a> },
            ...(owner ? [branch] : []),
            { title: 'Trạng thái', key: 'todo', render: (_, p) => (p.draft ? <Tag color="warning">{p.draft} dòng chờ duyệt</Tag> : <Tag color="success">✓ Đã chốt</Tag>) },
            { title: 'Đã tính (nghìn)', key: 'ok', align: 'right', render: (_, p) => thousands(p.confirmedMoney) },
            { title: 'Chờ duyệt (nghìn)', key: 'wait', align: 'right', render: (_, p) => (p.draftMoney ? thousands(p.draftMoney) : '–') },
          ]}
        />
      </Card>
      {data && data.bills.length > 0 && (
        <Card size="small" title={`Hóa đơn chưa có trong sổ thu (${data.bills.length})`}>
          <Typography.Paragraph type="secondary">Mọi khoản thu đều phải ghi vào sổ thu. Mở trang sổ đúng ngày để ghép, hoặc bỏ nếu gửi trùng.</Typography.Paragraph>
          <Table<LooseBill>
            size="small"
            rowKey="id"
            dataSource={data.bills}
            scroll={{ x: 'max-content' }}
            pagination={{ defaultPageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
            expandable={{ expandRowByClick: true, expandedRowRender: (b) => <BillView bill={b} onSaved={load} /> }}
            columns={[
              { title: 'Số', key: 'no', render: (_, b) => b.serial ?? '?' },
              { title: 'Ngày', key: 'date', render: (_, b) => fmt(b.date) },
              ...(owner ? [branch] : []),
              { title: 'Biển số', key: 'plate', render: (_, b) => b.plate ?? '–' },
              { title: 'Điện thoại', key: 'phone', render: (_, b) => b.phone ?? '–' },
              { title: 'Tổng (nghìn)', key: 'total', align: 'right', render: (_, b) => thousands(b.total) },
              { title: '', key: 'act', align: 'right', render: (_, b) => (
                <Space size={12} onClick={(e) => e.stopPropagation()}>
                  {owner && b.photoId !== null && <a onClick={() => isPage(b)}>Đây là sổ thu</a>}
                  <a onClick={() => drop(b)}>Bỏ</a>
                </Space>
              ) },
            ]}
          />
        </Card>
      )}
    </Space>
  );
}

function Detail({ id }: { id: number }) {
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const owner = useMe().role === 'owner';
  const [page, setPage] = useState<Page | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      loadPage(id)
        .then((p) => {
          setPage(p);
          setErr(null);
        })
        .catch((e: Error) => setErr(e.message)),
    [id],
  );
  useEffect(() => void load(), [load]);

  const back = (
    <Button type="link" icon={<ArrowLeftOutlined />} style={{ paddingInline: 0 }} onClick={() => go('ledger')}>
      Tất cả trang sổ
    </Button>
  );
  if (err)
    return (
      <Space orientation="vertical">
        {back}
        <Alert type="error" showIcon title={`Không mở được trang sổ: ${err}`} />
      </Space>
    );
  if (!page) return <Card loading />;

  const after = async () => {
    setOpen(null);
    setPicked([]);
    ledgerChanged();
    await load();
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

  const draft = page.lines.filter((l) => l.status === 'draft');
  const easy = onlyDate(page.lines);
  const chosen = draft.filter((l) => picked.includes(l.id));
  const warnings = pageReasons(page.lines);
  const approve = () =>
    modal.confirm({
      title: `Duyệt ${chosen.length} dòng đã chọn?`,
      content: `${thousands(chosen.reduce((t, l) => t + moneyOf(l), 0))} nghìn đồng sẽ được tính vào ngày ${fmt(page.date)}, đúng như phần mềm đã đọc.`,
      okText: 'Duyệt',
      cancelText: 'Xem lại',
      onOk: () => run(() => confirmLines(chosen.map((l) => l.id)), `Đã duyệt ${chosen.length} dòng.`),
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
          go('ledger');
        } catch (e) {
          message.error((e as Error).message);
        }
      },
    });

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div>
        {back}
        <Typography.Title level={3} style={{ margin: 0 }}>
          Sổ thu {page.branch.code}, {fmt(page.date)}
        </Typography.Title>
        <Typography.Text type="secondary">
          {page.branch.name} · ảnh gửi lúc {dayjs(page.uploadedAt).format('HH:mm DD/MM/YYYY')}
        </Typography.Text>
      </div>
      {warnings.length > 0 && <Alert type="warning" showIcon title={warnings.length === 1 ? warnings[0] : 'Trang này cần xem lại'} description={warnings.length > 1 && warnings.map((w) => <div key={w}>{w}</div>)} />}

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={11}>
          <Card size="small" title="Ảnh gốc" style={{ position: 'sticky', top: 16 }}>
            <PagePhoto photoId={page.photoId} />
            {owner && page.lines.every((l) => l.status !== 'removed') && (
              <a style={{ display: 'inline-block', marginTop: 8 }} onClick={isBill}>
                Đây là hóa đơn, không phải sổ thu?
              </a>
            )}
          </Card>
        </Col>
        <Col xs={24} xl={13}>
          <Card size="small" title="Phần mềm đọc được">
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
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                {totals(page).map((t) => (
                  <div key={t.label}>
                    <Typography.Text type="secondary">{t.label}</Typography.Text>
                    <div style={{ color: t.same ? token.colorSuccessText : token.colorErrorText }}>
                      {t.same ? `✓ ${thousands(t.sum)}` : `Cộng ${thousands(t.sum)}, sổ ghi ${thousands(t.written)}`}
                    </div>
                  </div>
                ))}
              </div>
              {draft.length > 0 && (
                <Space wrap>
                  {easy.length > 0 && <Button onClick={() => setPicked(easy.map((l) => l.id))}>Chọn {easy.length} dòng chỉ vướng ngày</Button>}
                  <Button type="primary" disabled={!chosen.length || !page.date} loading={busy} onClick={approve}>
                    {chosen.length ? `Duyệt ${chosen.length} dòng đã chọn` : 'Duyệt các dòng đã chọn'}
                  </Button>
                </Space>
              )}
              <Typography.Text type="secondary">Tiền tính bằng nghìn đồng, như trong sổ. Bấm vào dòng để sửa.</Typography.Text>
            </Space>
            <Table<Line>
              size="small"
              rowKey="id"
              dataSource={page.lines}
              pagination={false}
              style={{ marginTop: 8 }}
              rowSelection={{ selectedRowKeys: picked, onChange: (k) => setPicked(k as number[]), getCheckboxProps: (l) => ({ disabled: l.status !== 'draft', 'aria-label': `Chọn dòng ${l.rowNo}` }) }}
              expandable={{
                showExpandColumn: false,
                expandRowByClick: true,
                expandedRowKeys: open === null ? [] : [open],
                onExpand: (yes, l) => setOpen(yes ? l.id : null),
                expandedRowRender: (l) => <LineEditor key={`${l.id}-${l.status}`} line={l} freeBills={page.freeBills} onDone={after} reload={load} />,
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
                      {l.cash !== null && <div>TM {thousands(l.cash)}</div>}
                      {l.transfer !== null && <div>CK {thousands(l.transfer)}</div>}
                      {l.cash === null && l.transfer === null && '–'}
                    </span>
                  ),
                },
                { title: 'Việc, trạng thái', key: 'state', render: (_, l) => <State l={l} /> },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </Space>
  );
}

function State({ l }: { l: Line }) {
  const me = useMe();
  const { token } = theme.useToken();
  const why = lineReasons(l);
  return (
    // Long words may break, or the table gets wider than a phone.
    <div style={{ overflowWrap: 'anywhere' }}>
      <div>{l.work ?? (l.isBill ? 'Bill' : '')}</div>
      {l.status === 'confirmed' && <span style={{ color: token.colorSuccessText }}>✓ Đã tính</span>}
      {l.status === 'removed' && <Typography.Text type="secondary">Đã bỏ</Typography.Text>}
      {l.status === 'draft' && (why.length ? <span style={{ color: token.colorErrorText }}>{why.join('. ')}</span> : <span style={{ color: token.colorWarningText }}>{waitText(l)}</span>)}
      {l.bill && l.bill.photoId !== null && (
        <div>
          <PhotoLink photoId={l.bill.photoId}>Xem ảnh hóa đơn</PhotoLink>
        </div>
      )}
      {l.customerId !== null && mayOpen(me.role, 'customers') && (
        <div>
          {/* The row opens on click: this link must not open it too. */}
          <a onClick={(e) => (e.stopPropagation(), go('customers', `id=${l.customerId}`))}>Xem khách hàng</a>
        </div>
      )}
    </div>
  );
}
