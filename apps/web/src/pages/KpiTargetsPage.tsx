// Chỉ tiêu KPI — SKETCH: monthly revenue target per branch for any month, saved in this browser only (no DB).
// Tabs: "Theo tháng" (choose a month → adjust, each change saves at once → approve "Chốt") and "Mức mặc định" (one number
// per branch for a 31-day month). A branch not edited for a month uses the default × days ÷ 31; approving a month keeps
// its numbers even if the default changes later. Kinh doanh and Tổng quan use these numbers.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, App, Button, Card, DatePicker, Descriptions, Empty, InputNumber, Progress, Space, Spin, Steps, Table, Tabs, Tag, theme, Typography } from 'antd';
import { CheckCircleOutlined, EditOutlined, PercentageOutlined, ThunderboltOutlined, UndoOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { go } from '../App';
import { approveMonth, monthTargets, resetMonth, scaleTargets, setMonth, setTarget, useKpiStore, type TargetSource } from '../sales/kpiTargets';
import { branchMonth, paceOn, pct1, money, type BranchMonth, vndExact } from '../sales/sampleSales';
import { SALES_FIRST_MONTH, useSampleSales } from '../sales/useSampleSales';
import { BrandFilter } from '../sales/BrandFilter';
import { PACE } from './SalesPage';
import { KpiDefaultsPanel } from './KpiDefaultsPanel';
import { ScaledPreview, TargetInput } from '../sales/TargetInput';

const MONTHS_AHEAD = 12;
const label = (m: string) => dayjs(`${m}-01`).format('MM/YYYY');
/** `#/kpi-targets?month=2027-01&branch=CN10`: the month to show and a row to highlight (from the branch drawer);
 * `#/kpi-targets?tab=defaults`: the "Mức mặc định" tab. */
const query = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '');
const SOURCE: Record<TargetSource, { color: string; text: string }> = {
  set: { color: 'processing', text: 'Đã sửa' },
  default: { color: 'default', text: 'Mặc định' },
};

export function KpiTargetsPage() {
  const { token } = theme.useToken();
  const { message, modal } = App.useApp();
  const { branches, lastDate, todayFraction, days, brands, err } = useSampleSales();
  const firstMonth = SALES_FIRST_MONTH;
  const kpi = useKpiStore();
  const { store, approvals } = kpi;
  const [tab, setTab] = useState<'month' | 'defaults'>(() => (query().get('tab') === 'defaults' ? 'defaults' : 'month'));
  const dataMonth = lastDate ? lastDate.slice(0, 7) : null;
  const [picked, setPicked] = useState<string | null>(() => query().get('month'));
  const month = picked && /^\d{4}-\d{2}$/.test(picked) ? picked : dataMonth;
  const [brand, setBrand] = useState('all');
  const [focus] = useState(() => query().get('branch'));
  const [pct, setPct] = useState<number | null>(null) // nothing picked → no preview;

  // A link or the back button can change ?month= while this page is open: follow it (no month → data month).
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash.split('?')[0] !== '#/kpi-targets') return;
      setPicked(query().get('month'));
      setTab(query().get('tab') === 'defaults' ? 'defaults' : 'month');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  // The URL keeps the tab and month (so a reload stays on it); the branch highlight is used once.
  useEffect(() => {
    if (tab === 'defaults') history.replaceState(null, '', '#/kpi-targets?tab=defaults');
    else if (month) history.replaceState(null, '', `#/kpi-targets?month=${month}`);
  }, [month, tab]);
  useEffect(() => {
    if (focus && branches) document.querySelector(`[data-row-key="${focus}"]`)?.scrollIntoView({ block: 'center' });
  }, [focus, branches]);

  const codes = useMemo(() => (branches ?? []).map((b) => b.code), [branches]);
  // In use for this month, and what each branch would use without this month's changes ("Bỏ sửa" goes back to it).
  const inUse = useMemo(() => (month && dataMonth ? monthTargets(kpi, codes, month) : null), [kpi, codes, month, dataMonth]);
  const base = useMemo(() => {
    if (!month || !dataMonth) return {};
    const { [month]: _, ...rest } = kpi.store;
    return monthTargets({ ...kpi, store: rest }, codes, month).values;
  }, [kpi, codes, month, dataMonth]);

  if (err) return <Alert type="error" showIcon title={`Không tải được: ${err}`} />;
  if (!branches || !inUse) return branches ? <Empty description="Chưa có ngày dữ liệu nào." /> : <Spin />;
  if (!lastDate || !dataMonth || !month) return <Empty description="Chưa có ngày dữ liệu nào." />;

  const approvedAt = approvals[month]?.at;
  const locked = Boolean(approvedAt);
  const hasSales = month === dataMonth; // the sample has sales for the data month only
  const rows = branchMonth(branches, hasSales ? days : [], hasSales ? lastDate : `${month}-01`, inUse.values, hasSales ? todayFraction : 1);
  const shown = brand === 'all' ? rows : rows.filter((m) => m.brand === brand);
  const changed = Object.keys(store[month] ?? {}).length;
  const total = rows.reduce((a, m) => a + m.target, 0);
  const pace = paceOn(lastDate, todayFraction);
  const shownCodes = shown.map((r) => r.code);
  const shownTotal = shown.reduce((a, r) => a + r.target, 0);
  const scaled = pct === null ? null : scaleTargets(Object.fromEntries(shownCodes.map((c) => [c, inUse.values[c]])), pct);
  const scaledShownTotal = scaled ? Object.values(scaled).reduce((a, v) => a + v, 0) : 0;
  const baseTotal = codes.reduce((a, c) => a + base[c], 0);
  const first = dayjs(`${firstMonth}-01`);
  const thisMonth = dayjs(`${dataMonth}-01`);
  const startedFrom = 'mức mặc định';
  const openDefaults = () => setTab('defaults');

  const saveOne = (code: string, vnd: number | null) => {
    const before = inUse.values[code];
    setTarget(month, code, vnd);
    message.success(vnd === null ? `${code}: bỏ sửa, dùng lại ${money(base[code])}` : `Đã lưu ${code}: ${money(before)} → ${money(Math.round(vnd))}`);
  };

  // Confirm dialogs: centred, with a short summary of what will change (clearer than small pop-ups, also in dark mode).
  const summary = (items: [string, ReactNode][]) => (
    <Descriptions size="small" bordered column={1} style={{ marginTop: 12 }} styles={{ label: { width: 130 } }}>
      {items.map(([k, v]) => (
        <Descriptions.Item key={k} label={k}>
          {v}
        </Descriptions.Item>
      ))}
    </Descriptions>
  );
  const vsBase = total === baseTotal ? 'bằng' : `${total > baseTotal ? '+' : '−'}${pct1(Math.abs(total - baseTotal) / baseTotal)} so với`;

  const confirmApprove = () =>
    modal.confirm({
      title: `Chốt chỉ tiêu tháng ${label(month)}?`,
      icon: <CheckCircleOutlined style={{ color: token.colorPrimary }} />,
      width: 480,
      content: (
        <>
          <Typography.Text type="secondary">Sau khi chốt, số bị khoá; muốn sửa phải bấm "Mở lại để sửa".</Typography.Text>
          {summary([
            ['Tổng KPI', <b key="t">{money(total)}</b>],
            ['Thay đổi', `${vsBase} ${startedFrom} (${money(baseTotal)})`],
            ['Chi nhánh', `${codes.length} chi nhánh · ${changed} đã sửa`],
            ['Sau khi chốt', 'Kinh doanh và Tổng quan hết ghi "tạm tính"; đổi mức mặc định sau này không làm đổi tháng này'],
          ])}
        </>
      ),
      okText: 'Chốt chỉ tiêu',
      cancelText: 'Huỷ',
      onOk: () => {
        // Keep the numbers of not-edited branches, so a later change of the default does not move this month.
        approveMonth(month, true, Object.fromEntries(codes.filter((c) => inUse.sources[c] === 'default').map((c) => [c, inUse.values[c]])));
        message.success(`Đã chốt chỉ tiêu tháng ${label(month)}`);
      },
    });

  const confirmReopen = () =>
    modal.confirm({
      title: `Mở lại tháng ${label(month)} để sửa?`,
      icon: <EditOutlined style={{ color: token.colorWarning }} />,
      content: 'Tháng này sẽ về "tạm tính" cho tới khi chốt lại. Số đã sửa riêng vẫn giữ nguyên; chi nhánh chưa sửa sẽ theo mức mặc định hiện tại.',
      okText: 'Mở lại',
      cancelText: 'Huỷ',
      onOk: () => {
        approveMonth(month, false);
        message.info(`Đã mở lại tháng ${label(month)}`);
      },
    });

  const confirmScale = () => {
    if (!scaled || pct === null || pct === 0) return;
    const up = pct > 0;
    const biggest = [...shownCodes].sort((a, b) => Math.abs(scaled[b] - inUse.values[b]) - Math.abs(scaled[a] - inUse.values[a]))[0];
    modal.confirm({
      title: `${up ? 'Tăng' : 'Giảm'} ${Math.abs(pct)}% chỉ tiêu tháng ${label(month)}?`,
      icon: <PercentageOutlined style={{ color: up ? token.colorSuccess : token.colorError }} />,
      width: 480,
      content: (
        <>
          <Typography.Text type="secondary">Làm tròn 1 tr. Sau đó vẫn sửa từng chi nhánh được.</Typography.Text>
          {summary([
            ['Áp dụng cho', brand === 'all' ? `cả ${codes.length} chi nhánh` : `${brand} (${shown.length} chi nhánh)`],
            [
              'Tổng',
              <span key="t">
                {money(shownTotal)} → <b>{money(scaledShownTotal)}</b> ({up ? '+' : '−'}
                {money(Math.abs(scaledShownTotal - shownTotal))})
              </span>,
            ],
            ['Ví dụ', biggest ? `${biggest}: ${money(inUse.values[biggest])} → ${money(scaled[biggest])}` : '—'],
          ])}
        </>
      ),
      okText: 'Áp dụng',
      cancelText: 'Huỷ',
      onOk: () => {
        setMonth(month, { ...inUse.values, ...scaled }, base);
        setPct(null);
        message.success(`Đã ${up ? 'tăng' : 'giảm'} ${Math.abs(pct)}% cho ${shown.length} chi nhánh`);
      },
    });
  };

  const confirmReset = () =>
    modal.confirm({
      title: `Bỏ mọi sửa đổi tháng ${label(month)}?`,
      icon: <UndoOutlined style={{ color: token.colorWarning }} />,
      content: `${changed} chi nhánh dùng lại ${startedFrom}. Tổng KPI: ${money(total)} → ${money(baseTotal)}.`,
      okText: 'Bỏ sửa đổi',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: () => {
        resetMonth(month);
        message.info(`Tháng ${label(month)}: đã bỏ ${changed} sửa đổi`);
      },
    });

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Chỉ tiêu KPI
          </Typography.Title>
          <Typography.Text type="secondary">
            Doanh thu cần đạt của từng chi nhánh, đặt riêng cho từng tháng. Trang <a onClick={() => go('sales')}>Kinh doanh</a> tính
            tiến độ theo các số này.
          </Typography.Text>
        </div>
        {tab === 'month' && (
        <DatePicker
          picker="month"
          allowClear={false}
          format="[Tháng] MM/YYYY"
          value={dayjs(`${month}-01`)}
          presets={[
            { label: 'Tháng này', value: thisMonth },
            { label: 'Tháng sau', value: thisMonth.add(1, 'month') },
          ]}
          disabledDate={(d: Dayjs) => d.isBefore(first, 'month') || d.isAfter(thisMonth.add(MONTHS_AHEAD, 'month'), 'month')}
          onChange={(d) => d && setPicked(d.format('YYYY-MM'))}
          cellRender={(cur, info) => {
            if (info.type !== 'month' || typeof cur !== 'object') return info.originNode;
            const m = cur.format('YYYY-MM');
            const dot = approvals[m] ? token.colorSuccess : store[m] ? token.colorPrimary : null;
            return (
              <div style={{ position: 'relative' }}>
                {info.originNode}
                {dot && (
                  <span
                    style={{ position: 'absolute', left: '50%', bottom: -6, width: 6, height: 6, marginLeft: -3, borderRadius: 3, background: dot }}
                  />
                )}
              </div>
            );
          }}
          renderExtraFooter={() => (
            <Space size={12} style={{ fontSize: 12, color: token.colorTextSecondary }}>
              <span>
                <Dot color={token.colorSuccess} /> đã chốt
              </span>
              <span>
                <Dot color={token.colorPrimary} /> đã sửa, chưa chốt
              </span>
            </Space>
          )}
        />
        )}
      </div>

      <Alert
        type="info"
        showIcon
        title={
          <span>
            <b>Chỉ lưu trên trình duyệt này</b>, chưa lưu vào hệ thống. Bản thật: lưu theo chi nhánh và tháng, nhập được từ
            file Excel.
          </span>
        }
      />

      <Tabs
        activeKey={tab}
        onChange={(k) => setTab(k as 'month' | 'defaults')}
        style={{ marginBottom: -16 }}
        items={[
          { key: 'month', label: 'Theo tháng' },
          { key: 'defaults', label: 'Mức mặc định' },
        ]}
      />

      {tab === 'defaults' ? (
        <KpiDefaultsPanel
          branches={branches}
          brands={brands}
          kpi={kpi}
          dataMonth={dataMonth}
          onOpenMonth={(m) => {
            setPicked(m);
            setTab('month');
          }}
        />
      ) : (
      <>
      <Card size="small">
        <Steps
          size="small"
          current={locked ? 3 : changed > 0 ? 2 : 1}
          items={[
            { title: 'Chọn tháng' },
            { title: 'Điều chỉnh số', content: 'Gõ số → Enter là lưu; hoặc tăng/giảm % cho tất cả' },
            { title: 'Chốt tháng', content: 'Sau khi chốt, Kinh doanh hết ghi "tạm tính"' },
          ]}
        />
      </Card>

      <Card size="small">
        {/* Summary strip: the month's total, how far it moved from where it started, how many branches were edited, status. */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            padding: '14px 16px',
            marginBottom: 12,
            borderRadius: token.borderRadiusLG,
            background: locked
              ? `linear-gradient(110deg, ${token.colorSuccessBg}, ${token.colorBgContainer})`
              : `linear-gradient(110deg, ${token.colorWarningBg}, ${token.colorBgContainer})`,
            border: `1px solid ${locked ? token.colorSuccessBorder : token.colorWarningBorder}`,
          }}
        >
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12, letterSpacing: 0.4 }}>
              TỔNG KPI THÁNG {label(month)}
            </Typography.Text>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.3, color: token.colorText }} title={vndExact(total)}>
                {money(total)}
              </span>
              {total !== baseTotal && (
                <span style={{ fontSize: 13, color: total > baseTotal ? token.colorSuccess : token.colorError }}>
                  {total > baseTotal ? '▲ +' : '▼ '}
                  {pct1((total - baseTotal) / baseTotal)} so với {startedFrom} ({money(baseTotal)})
                </span>
              )}
            </div>
          </div>
          <div style={{ minWidth: 200 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {changed === 0 ? `Đang theo ${startedFrom}` : `${changed}/${codes.length} chi nhánh đã sửa`}
            </Typography.Text>
            <Progress percent={Math.round((changed / codes.length) * 100)} showInfo={false} size="small" strokeColor={token.colorPrimary} />
          </div>
          <Space size={12} wrap>
            {locked ? (
              <Tag color="success" icon={<CheckCircleOutlined />} style={{ fontSize: 13, padding: '2px 10px' }}>
                Đã chốt {dayjs(approvedAt).format('DD/MM HH:mm')}
              </Tag>
            ) : (
              <Tag color="warning" style={{ fontSize: 13, padding: '2px 10px' }}>
                Tạm tính — chưa chốt
              </Tag>
            )}
            {locked ? (
              <Button onClick={confirmReopen} icon={<EditOutlined />}>Mở lại để sửa</Button>
            ) : (
              <Button onClick={confirmApprove} type="primary" icon={<CheckCircleOutlined />}>
                  Chốt chỉ tiêu tháng
                </Button>
            )}
          </Space>
        </div>
        {!locked && (
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: '-4px 0 12px' }}>
            Số đã tự lưu khi gõ. <b>Chốt</b> = duyệt xong, khoá tháng; Kinh doanh hết ghi "tạm tính".
          </Typography.Paragraph>
        )}

        {/* Quick adjust: one % for every branch shown (all, or one brand), with the new total before applying. */}
        {!locked && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 10,
              padding: '10px 12px',
              marginBottom: 12,
              borderRadius: token.borderRadius,
              background: token.colorFillQuaternary,
              border: `1px dashed ${token.colorBorder}`,
            }}
          >
            <Typography.Text strong>
              <ThunderboltOutlined style={{ color: token.colorPrimary }} /> Điều chỉnh nhanh
            </Typography.Text>
            <Typography.Text type="secondary">{brand === 'all' ? `cả ${codes.length} chi nhánh` : `${brand} (${shown.length} chi nhánh)`}</Typography.Text>
            <Space size={4} wrap>
              {[-10, -5, 5, 10].map((v) => (
                <Button key={v} size="small" type={pct === v ? 'primary' : 'default'} onClick={() => setPct(pct === v ? null : v)}>
                  {v > 0 ? `+${v}` : v}%
                </Button>
              ))}
              <InputNumber<number>
                size="small"
                value={pct}
                onChange={setPct}
                step={1}
                precision={0}
                min={-90}
                max={200}
                suffix="%"
                style={{ width: 80 }}
                aria-label="Phần trăm tăng giảm"
              />
            </Space>
            {!pct && <Typography.Text type="secondary">Chọn % để xem trước số mới ở từng dòng</Typography.Text>}
            {scaled && !!pct && (
              <Typography.Text>
                {money(shownTotal)} → <b>{money(scaledShownTotal)}</b>
              </Typography.Text>
            )}
            <Button onClick={confirmScale} size="small" type="primary" icon={<PercentageOutlined />} disabled={!scaled || !pct}>
              {pct ? `Áp dụng ${pct > 0 ? '+' : ''}${pct}%` : 'Áp dụng'}
            </Button>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
          <BrandFilter value={brand} onChange={setBrand} brands={brands} branches={rows} />
          <Button onClick={confirmReset} size="small" type="text" icon={<UndoOutlined />} disabled={locked || changed === 0}>
            Bỏ sửa đổi tháng này
          </Button>
        </div>

        <Typography.Paragraph type="secondary" style={{ margin: '0 0 12px' }}>
          Chi nhánh chưa sửa riêng dùng <b>mức mặc định</b>, tính theo số ngày của tháng —{' '}
          <a onClick={openDefaults}>xem / sửa mức mặc định</a>.
          {locked && ' Tháng đã chốt giữ nguyên số, kể cả khi đổi mức mặc định.'}
        </Typography.Paragraph>
        {!hasSales && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            title={`Tháng ${label(month)} chưa có doanh thu — đang đặt trước chỉ tiêu.`}
          />
        )}
        {locked && (
          <Alert type="success" showIcon style={{ marginBottom: 12 }} title={`Tháng ${label(month)} đã chốt. Muốn sửa: bấm "Mở lại để sửa".`} />
        )}

        <Table<BranchMonth>
          size="small"
          rowKey="code"
          dataSource={shown}
          pagination={false}
          scroll={{ x: 'max-content' }}
          onRow={(r) => (r.code === focus ? { style: { background: token.colorPrimaryBg } } : {})}
          columns={[
            { title: 'Chi nhánh', dataIndex: 'code', width: 80, render: (v: string) => <b>{v}</b> },
            { title: 'Tên', dataIndex: 'name', responsive: ['md'] },
            {
              title: 'KPI tháng (triệu đồng)',
              key: 'target',
              width: 240,
              render: (_: unknown, r) => (
                <Space size={8}>
                  <TargetInput key={`${month}-${r.code}-${r.target}`} value={r.target} disabled={locked} onSave={(vnd) => saveOne(r.code, vnd)} />
                  {!locked && pct ? <ScaledPreview from={r.target} to={scaled?.[r.code]} /> : null}
                </Space>
              ),
            },
            {
              title: 'Nguồn số',
              key: 'source',
              render: (_: unknown, r) => {
                const src = inUse.sources[r.code];
                return (
                  <Space size={4}>
                    <Tag color={SOURCE[src].color} style={{ marginInlineEnd: 0 }}>
                      {SOURCE[src].text}
                    </Tag>
                    {src === 'set' && !locked && (
                      <Button size="small" type="link" onClick={() => saveOne(r.code, null)}>
                        Bỏ sửa ({money(base[r.code])})
                      </Button>
                    )}
                  </Space>
                );
              },
            },
            ...(hasSales
              ? [
                  { title: 'Đã bán đến nay', dataIndex: 'revenueMonth', align: 'right' as const, render: money },
                  {
                    title: `Đạt (cần ${pct1(pace)})`,
                    key: 'reached',
                    render: (_: unknown, r: BranchMonth) => (
                      <Tag color={PACE[r.status].color} icon={PACE[r.status].icon} style={{ marginInlineEnd: 0 }}>
                        {pct1(r.reached)}
                      </Tag>
                    ),
                  },
                ]
              : []),
          ]}
        />
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: '8px 0 0' }}>
          "Mặc định" = chưa sửa riêng tháng này, lấy theo <a onClick={openDefaults}>mức mặc định</a> (tháng ít ngày → thấp hơn).
          "Đã sửa" = đặt riêng cho tháng này, không bị đổi khi sửa mức mặc định.
        </Typography.Paragraph>
      </Card>
      </>
      )}
    </Space>
  );
}

function Dot({ color }: { color: string }) {
  return <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: 3, background: color, marginRight: 4, verticalAlign: 'middle' }} />;
}
