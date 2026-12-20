// Chỉ tiêu KPI → "Mức mặc định": one monthly target per branch (for a 31-day month). Every month where a branch was not
// edited uses it, scaled by the days of that month. Approved months keep the numbers they had. Browser-only (sketch).
import { useMemo, useState } from 'react';
import { App, Button, Card, InputNumber, Space, Table, Tag, theme, Typography } from 'antd';
import { PercentageOutlined, ThunderboltOutlined, UndoOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { baseDefault, defaultFor, resetDefaults, scaleTargets, setDefaults, type KpiState } from '../sales/kpiTargets';
import { money, suggestedTarget, vndExact, type SalesBranch } from '../sales/sampleSales';
import { BrandFilter } from '../sales/BrandFilter';
import { ScaledPreview, TargetInput } from '../sales/TargetInput';

const label = (m: string) => dayjs(`${m}-01`).format('MM/YYYY');

type Row = SalesBranch & { value: number; edited: boolean };

export function KpiDefaultsPanel({
  branches,
  brands,
  kpi,
  dataMonth,
  onOpenMonth,
}: {
  branches: SalesBranch[];
  brands: string[];
  kpi: KpiState;
  dataMonth: string;
  onOpenMonth: (month: string) => void;
}) {
  const { token } = theme.useToken();
  const { message, modal } = App.useApp();
  const [brand, setBrand] = useState('all');
  const [pct, setPct] = useState<number | null>(null) // nothing picked → no preview;
  const { defaults, approvals } = kpi;

  const rows: Row[] = useMemo(
    () => branches.map((b) => ({ ...b, value: baseDefault(defaults, b.code), edited: defaults.values[b.code] !== undefined })),
    [branches, defaults],
  );
  const shown = brand === 'all' ? rows : rows.filter((r) => r.brand === brand);
  const total = rows.reduce((a, r) => a + r.value, 0);
  const edited = rows.filter((r) => r.edited).length;
  const shownTotal = shown.reduce((a, r) => a + r.value, 0);
  const scaled = pct === null ? null : scaleTargets(Object.fromEntries(shown.map((r) => [r.code, r.value])), pct);
  const scaledTotal = scaled ? Object.values(scaled).reduce((a, v) => a + v, 0) : 0;
  const approved = Object.keys(approvals).sort();
  // Examples of how the default turns into a month: this data month and a short month (next February).
  const feb = dayjs(`${dataMonth}-01`).month() < 1 ? dayjs(`${dataMonth}-01`).month(1) : dayjs(`${dataMonth}-01`).add(1, 'year').month(1);
  const febMonth = feb.format('YYYY-MM');

  const saveOne = (code: string, vnd: number | null) => {
    const before = baseDefault(defaults, code);
    setDefaults({ [code]: vnd });
    message.success(vnd === null ? `${code}: về số gợi ý ${money(suggestedTarget(code))}` : `Mặc định ${code}: ${money(before)} → ${money(Math.round(vnd))}`);
  };

  const approvedNote = approved.length
    ? `Tháng đã chốt (${approved.map(label).join(', ')}) giữ nguyên số đã chốt.`
    : 'Chưa có tháng nào chốt.';

  const confirmScale = () => {
    if (!scaled || !pct) return;
    const up = pct > 0;
    modal.confirm({
      title: `${up ? 'Tăng' : 'Giảm'} ${Math.abs(pct)}% mức mặc định?`,
      icon: <PercentageOutlined style={{ color: up ? token.colorSuccess : token.colorError }} />,
      content: (
        <>
          {brand === 'all' ? `Cả ${rows.length} chi nhánh` : `${brand} (${shown.length} chi nhánh)`}: {money(shownTotal)} → <b>{money(scaledTotal)}</b>{' '}
          (tháng 31 ngày, làm tròn 1 tr). Áp dụng cho mọi tháng chi nhánh chưa sửa riêng. {approvedNote}
        </>
      ),
      okText: 'Áp dụng',
      cancelText: 'Huỷ',
      onOk: () => {
        setDefaults(scaled);
        setPct(null);
        message.success(`Đã ${up ? 'tăng' : 'giảm'} ${Math.abs(pct)}% mức mặc định cho ${shown.length} chi nhánh`);
      },
    });
  };

  const confirmReset = () =>
    modal.confirm({
      title: 'Đưa mọi chi nhánh về số gợi ý?',
      icon: <UndoOutlined style={{ color: token.colorWarning }} />,
      content: `${edited} chi nhánh đã sửa sẽ về số gợi ý. Tổng mặc định: ${money(total)} → ${money(rows.reduce((a, r) => a + suggestedTarget(r.code), 0))}. ${approvedNote}`,
      okText: 'Về số gợi ý',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: () => {
        resetDefaults();
        message.info('Mức mặc định đã về số gợi ý');
      },
    });

  return (
    <Card size="small">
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
          background: token.colorFillQuaternary,
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <div>
          <Typography.Text type="secondary" style={{ fontSize: 12, letterSpacing: 0.4 }}>
            TỔNG MỨC MẶC ĐỊNH (THÁNG 31 NGÀY)
          </Typography.Text>
          <div style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.3 }} title={vndExact(total)}>
            {money(total)}
          </div>
        </div>
        <Space orientation="vertical" size={2} style={{ textAlign: 'right' }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {edited === 0 ? `Cả ${rows.length} chi nhánh đang dùng số gợi ý` : `${edited}/${rows.length} chi nhánh đã đặt riêng`}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {defaults.updatedAt ? `Cập nhật lần cuối ${dayjs(defaults.updatedAt).format('DD/MM/YYYY HH:mm')}` : 'Chưa cập nhật lần nào'}
          </Typography.Text>
        </Space>
      </div>

      <Typography.Paragraph type="secondary" style={{ margin: '0 0 12px' }}>
        Tháng nào chi nhánh <b>chưa sửa riêng</b> sẽ dùng số này, tính theo số ngày của tháng (tháng 30 ngày × 30/31, tháng 2 ×
        28/31). {approvedNote}{' '}
        <a onClick={() => onOpenMonth(dataMonth)}>Sửa riêng một tháng → tab Theo tháng</a>.
      </Typography.Paragraph>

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
        <Typography.Text type="secondary">{brand === 'all' ? `cả ${rows.length} chi nhánh` : `${brand} (${shown.length} chi nhánh)`}</Typography.Text>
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
            aria-label="Phần trăm tăng giảm mức mặc định"
          />
        </Space>
        {!pct && <Typography.Text type="secondary">Chọn % để xem trước số mới ở từng dòng</Typography.Text>}
        {scaled && !!pct && (
          <Typography.Text>
            {money(shownTotal)} → <b>{money(scaledTotal)}</b>
          </Typography.Text>
        )}
        <Button onClick={confirmScale} size="small" type="primary" icon={<PercentageOutlined />} disabled={!scaled || !pct}>
          {pct ? `Áp dụng ${pct > 0 ? '+' : ''}${pct}%` : 'Áp dụng'}
        </Button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
        <BrandFilter value={brand} onChange={setBrand} brands={brands} branches={rows} />
        <Button onClick={confirmReset} size="small" type="text" icon={<UndoOutlined />} disabled={edited === 0}>
          Đưa tất cả về số gợi ý
        </Button>
      </div>

      <Table<Row>
        size="small"
        rowKey="code"
        dataSource={shown}
        pagination={false}
        scroll={{ x: 'max-content' }}
        columns={[
          { title: 'Chi nhánh', dataIndex: 'code', width: 80, render: (v: string) => <b>{v}</b> },
          { title: 'Tên', dataIndex: 'name', responsive: ['md'] },
          {
            title: 'Mặc định / tháng 31 ngày (triệu đồng)',
            key: 'value',
            width: 260,
            render: (_: unknown, r) => (
              <Space size={8}>
                <TargetInput key={`${r.code}-${r.value}`} value={r.value} disabled={false} onSave={(vnd) => saveOne(r.code, vnd)} />
                {pct ? <ScaledPreview from={r.value} to={scaled?.[r.code]} /> : null}
              </Space>
            ),
          },
          {
            title: `Ví dụ tháng ${label(febMonth)} (${feb.daysInMonth()} ngày)`,
            key: 'feb',
            align: 'right',
            render: (_: unknown, r) => money(defaultFor(defaults, r.code, febMonth)),
          },
          {
            title: 'Nguồn số',
            key: 'source',
            render: (_: unknown, r) => (
              <Space size={4}>
                <Tag color={r.edited ? 'processing' : 'default'} style={{ marginInlineEnd: 0 }}>
                  {r.edited ? 'Đã đặt' : 'Số gợi ý'}
                </Tag>
                {r.edited && (
                  <Button size="small" type="link" onClick={() => saveOne(r.code, null)}>
                    Về số gợi ý ({money(suggestedTarget(r.code))})
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />
      <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: '8px 0 0' }}>
        "Số gợi ý" = số mẫu tự tạo để xem bố cục. Bản thật: lưu trong hệ thống, có người sửa và thời gian sửa.
      </Typography.Paragraph>
    </Card>
  );
}
