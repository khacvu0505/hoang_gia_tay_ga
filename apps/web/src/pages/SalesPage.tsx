// Kinh doanh: revenue by day and branch from the approved sổ thu lines, KPI progress, highest and lowest branches.
// It shows the newest day that is over, not "today so far": the photos come at the end of the day.
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Alert, Card, Col, DatePicker, Empty, Grid, Progress, Row, Space, Spin, Switch, Table, Tag, theme, Tooltip, Typography } from 'antd';
import { CheckCircleOutlined, ExclamationCircleOutlined, WarningOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { dayPresets } from '../dashboard/datePresets';
import { RowItem, Rows } from '../dashboard/parts';
import { branchMonth, dailyByBrand, paceOn, paceStatus, pct1, money, type BranchMonth, type PaceStatus, vndExact } from '../sales/sales';
import { useSales } from '../sales/useSales';
import { BrandFilter } from '../sales/BrandFilter';
import { BranchSalesDrawer } from '../sales/BranchSalesDrawer';
import { useDataMonthTargets } from '../sales/kpiTargets';
import { go } from '../App';

/** `#/sales?branch=CN10` (from Tổng quan) opens that branch. Read once, then the URL is cleaned. */
const branchFromHash = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('branch');

const SalesChart = lazy(() => import('../charts/SalesChart').then((m) => ({ default: m.SalesChart })));

const pct = (x: number) => `${Math.round(x * 100)}%`;
export const PACE: Record<PaceStatus, { color: string; text: string; icon: ReactNode }> = {
  ahead: { color: 'success', text: 'Đúng tiến độ', icon: <CheckCircleOutlined /> },
  near: { color: 'warning', text: 'Hơi chậm', icon: <WarningOutlined /> },
  behind: { color: 'error', text: 'Chậm', icon: <ExclamationCircleOutlined /> },
};

/** Bar colour from the same status as the tag beside it, so the two always agree. */
const paceColor = (s: PaceStatus, token: { colorSuccess: string; colorWarning: string; colorError: string }) =>
  s === 'ahead' ? token.colorSuccess : s === 'near' ? token.colorWarning : token.colorError;

/** Said on the page itself as long as rows without a photo are in the numbers. */
export function SampleBanner() {
  return (
    <Alert
      type="info"
      showIcon
      title={
        <span>
          Có <b>số liệu mẫu</b> để xem trước. Chỉ những dòng sổ thu đọc từ ảnh mới là số từ giấy.
        </span>
      }
    />
  );
}

export function SalesPage() {
  const { token } = theme.useToken();
  const { branches, lastDate, days, brands, waiting, sample, err } = useSales();
  const phone = !Grid.useBreakpoint().md;
  const [picked, setPicked] = useState<string | null>(null);
  const [brand, setBrand] = useState<string>('all');
  const [onlyBehind, setOnlyBehind] = useState(false);
  const [openCode, setOpenCode] = useState<string | null>(branchFromHash);
  const { targets, approved } = useDataMonthTargets(branches, lastDate);
  useEffect(() => {
    if (window.location.hash.includes('?')) history.replaceState(null, '', '#/sales');
  }, []);

  if (err) return <Alert type="error" showIcon title={`Không tải được: ${err}`} />;
  if (!branches) return <Spin />;
  if (!lastDate) {
    return (
      <Empty description={waiting.lines ? `Chưa có dòng sổ thu nào được duyệt. ${waiting.lines} dòng đang chờ.` : 'Chưa có sổ thu nào.'}>
        <a onClick={() => go(waiting.lines ? 'ledger' : 'sources')}>{waiting.lines ? 'Duyệt sổ thu' : 'Kết nối thư mục ảnh'}</a>
      </Empty>
    );
  }

  const date = picked ?? lastDate;
  const first = dayjs(lastDate).startOf('month').format('YYYY-MM-DD');
  const prevDate = dayjs(date).subtract(1, 'day').format('YYYY-MM-DD');
  const month = branchMonth(branches, days, date, targets);
  const prev = date > first ? branchMonth(branches, days, prevDate, targets) : null;
  const sum = (rows: BranchMonth[], k: 'revenueDay' | 'waitingDay' | 'revenueMonth' | 'target') => rows.reduce((a, r) => a + (r[k] ?? 0), 0);
  const dayRevenue = sum(month, 'revenueDay');
  const noBook = month.filter((m) => m.revenueDay === null);
  // Compared only over the branches with a sổ thu on both days, else a missing page reads as a drop in sales.
  const both = prev ? month.filter((m, i) => m.revenueDay !== null && prev[i].revenueDay !== null) : [];
  const prevRevenue = prev ? sum(prev.filter((m) => both.some((b) => b.code === m.code)), 'revenueDay') : 0;
  const change = prevRevenue ? (sum(both, 'revenueDay') - prevRevenue) / prevRevenue : null;
  const dayVisits = days.filter((d) => d.date === date).reduce((a, d) => a + d.visits, 0);
  const reached = sum(month, 'revenueMonth') / sum(month, 'target');
  const pace = paceOn(date);
  const daysPassed = dayjs(date).date();
  const daysLeft = dayjs(date).daysInMonth() - daysPassed;
  const dm = dayjs(date).format('DD/MM');
  const inBrand = brand === 'all' ? month : month.filter((m) => m.brand === brand);
  const behindMark = inBrand.filter((m) => m.status !== 'ahead'); // "Hơi chậm" and "Chậm"
  const shown = onlyBehind ? behindMark : inBrand;
  const ranked = [...month].sort((a, b) => b.reached - a.reached);
  const companyPace = PACE[paceStatus(reached, pace)];

  return (
    <Space orientation="vertical" size={24} style={{ width: '100%' }}>
      <div
        style={{
          padding: '20px 24px',
          borderRadius: token.borderRadiusLG,
          background: `linear-gradient(110deg, ${token.colorPrimaryBg}, ${token.colorBgContainer})`,
          border: `1px solid ${token.colorBorderSecondary}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Kinh doanh
          </Typography.Title>
          <Typography.Text type="secondary">
            Doanh thu ngày <b>{dayjs(date).format('DD/MM/YYYY')}</b> và cả tháng {dayjs(date).format('MM/YYYY')} đến ngày này, tính từ sổ thu đã duyệt
          </Typography.Text>
        </div>
        <DatePicker
          allowClear={false}
          format="DD/MM/YYYY"
          value={dayjs(date)}
          presets={dayPresets({ firstDate: first, lastDate })}
          disabledDate={(d: Dayjs) => d.isBefore(first, 'day') || d.isAfter(lastDate, 'day')}
          onChange={(d) => d && setPicked(d.format('YYYY-MM-DD'))}
        />
      </div>

      {sample && <SampleBanner />}
      {waiting.lines > 0 && (
        <Alert
          type="warning"
          showIcon
          title={
            <>
              Còn <b>{waiting.lines} dòng sổ thu</b> ({money(waiting.money)}) chờ duyệt, chưa tính vào doanh thu. <a onClick={() => go('ledger')}>Duyệt sổ thu ›</a>
            </>
          }
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={12} lg={6}>
          <Stat title={`Doanh thu ngày ${dm}`} value={money(dayRevenue)} exact={dayRevenue}>
            {change !== null && (
              <div style={{ color: change >= 0 ? token.colorSuccess : token.colorError }}>
                {change >= 0 ? '▲ cao hơn' : '▼ thấp hơn'} {pct(Math.abs(change))} so với hôm trước ({dayjs(prevDate).format('DD/MM')})
                {both.length < month.length && `, tính trên ${both.length} chi nhánh có đủ sổ 2 ngày`}
              </div>
            )}
            {sum(month, 'waitingDay') > 0 && <div>chờ duyệt thêm {money(sum(month, 'waitingDay'))}</div>}
            <div title={noBook.map((m) => `${m.code} · ${m.name}`).join('\n')}>
              {noBook.length === 0
                ? `đủ sổ thu ${month.length}/${month.length} chi nhánh`
                : `chưa có sổ thu: ${noBook.length <= 4 ? noBook.map((m) => m.code).join(', ') : `${noBook.length}/${month.length} chi nhánh`}`}
            </div>
          </Stat>
        </Col>
        <Col xs={12} lg={6}>
          <Stat
            title={`Doanh thu 01–${dayjs(date).format('DD/MM')}`}
            value={money(sum(month, 'revenueMonth'))}
            exact={sum(month, 'revenueMonth')}
          >
            <div>
              trên KPI cả tháng <b style={{ color: token.colorText }}>{money(sum(month, 'target'))}</b>
            </div>
            <Progress
              percent={Math.min(100, reached * 100)}
              showInfo={false}
              size="small"
              strokeColor={paceColor(paceStatus(reached, pace), token)}
              style={{ margin: '2px 0' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span>
                còn thiếu {money(Math.max(0, sum(month, 'target') - sum(month, 'revenueMonth')))} trong {daysLeft} ngày
              </span>
              <Tooltip
                title={
                  approved
                    ? 'KPI tháng đã được chốt. Bấm để xem.'
                    : 'KPI tháng chưa chốt: đang dùng số mặc định / số đang sửa. Bấm để xem và chốt ở Chỉ tiêu KPI.'
                }
              >
                <Tag
                  color={approved ? 'success' : 'warning'}
                  style={{ margin: 0, fontSize: 12, cursor: 'pointer' }}
                  onClick={() => go('kpi-targets')}
                >
                  KPI {approved ? 'đã chốt' : 'tạm tính'} ›
                </Tag>
              </Tooltip>
            </div>
          </Stat>
        </Col>
        <Col xs={12} lg={6}>
          <Stat title="Đã đạt KPI tháng" value={pct1(reached)}>
            <PaceBar reached={reached} pace={pace} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Tag color={companyPace.color} icon={companyPace.icon} style={{ margin: 0 }}>
                {companyPace.text}
              </Tag>
              <span>
                mốc ngày {dm}: <b style={{ color: token.colorText }}>{pct1(pace)}</b>
              </span>
            </div>
            <div style={{ marginTop: 2 }}>
              = đã qua {daysPassed}/{dayjs(date).daysInMonth()} ngày của tháng (vạch dọc trên thanh)
            </div>
          </Stat>
        </Col>
        <Col xs={12} lg={6}>
          <Stat title={`Số lượt thu ngày ${dm}`} value={dayVisits.toLocaleString('vi-VN')}>
            {dayVisits > 0
              ? `mỗi dòng sổ thu là một lượt, trung bình ${vndExact(Math.round(dayRevenue / dayVisits / 1000) * 1000)}`
              : 'chưa có dòng nào được duyệt'}
          </Stat>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        {brands.map((b) => {
          const rows = month.filter((m) => m.brand === b);
          const r = rows.reduce((a, x) => a + x.revenueMonth, 0) / rows.reduce((a, x) => a + x.target, 0);
          const st = PACE[paceStatus(r, pace)];
          return (
            <Col key={b} xs={24} md={8}>
              <Card size="small" style={{ height: '100%' }}>
                <Typography.Text strong>{b}</Typography.Text>
                <Typography.Text type="secondary"> · {rows.length} chi nhánh</Typography.Text>
                <div style={{ fontSize: 12, color: token.colorTextSecondary, marginTop: 4 }}>Doanh thu 01–{dayjs(date).format('DD/MM')}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 22, fontWeight: 600 }} title={vndExact(rows.reduce((a, x) => a + x.revenueMonth, 0))}>
                    {money(rows.reduce((a, x) => a + x.revenueMonth, 0))}
                  </span>
                  <Tag color={st.color} icon={st.icon}>
                    đạt {pct1(r)} KPI tháng
                  </Tag>
                </div>
                <div style={{ fontSize: 12, color: token.colorTextSecondary }}>
                  Bán đều như hiện tại thì cuối tháng đạt{' '}
                  <b style={{ color: token.colorText }}>
                    {pct1(rows.reduce((a, x) => a + x.forecast, 0) / rows.reduce((a, x) => a + x.target, 0))} KPI
                  </b>
                  <br />
                  {rows.filter((x) => x.status === 'behind').length === 0
                    ? 'Không chi nhánh nào chậm nhiều'
                    : `${rows.filter((x) => x.status === 'behind').length} chi nhánh chậm nhiều (thiếu hơn 10% so với mốc)`}
                </div>
              </Card>
            </Col>
          );
        })}
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={16}>
          <Card title="Doanh thu theo ngày" size="small" extra={<Typography.Text type="secondary" className="hide-on-phone">Chỉ vào cột để xem từng ngày</Typography.Text>}>
            <Suspense fallback={<Spin />}>
              <SalesChart
                data={dailyByBrand(branches, days, date)}
                brands={brands}
                perDayTarget={sum(month, 'target') / dayjs(date).daysInMonth()}
              />
            </Suspense>
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title="Tiến độ KPI tháng" size="small" style={{ height: '100%' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Cao nhất
            </Typography.Text>
            <RankList rows={ranked.slice(0, 3)} onOpen={setOpenCode} />
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 12 }}>
              Thấp nhất
            </Typography.Text>
            <RankList rows={ranked.slice(-3).reverse()} onOpen={setOpenCode} />
          </Card>
        </Col>
      </Row>

      <Card
        title="Theo chi nhánh"
        size="small"
        extra={
          <label style={{ cursor: 'pointer' }}>
            <span style={{ marginInlineEnd: 8 }}>Chỉ nơi dưới mốc ({behindMark.length})</span>
            <Switch size="small" checked={onlyBehind} onChange={setOnlyBehind} />
          </label>
        }
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
          Nơi đạt KPI thấp nhất xếp trước. Bấm một dòng để xem chi tiết.
        </Typography.Paragraph>
        <div style={{ marginBottom: 12 }}>
          <BrandFilter value={brand} onChange={setBrand} brands={brands} branches={month} />
        </div>
        <Table<BranchMonth>
          size="small"
          rowKey="code"
          dataSource={shown}
          pagination={false}
          // Only the branch name may wrap, so every column fits on a 1280 px laptop.
          style={{ whiteSpace: 'nowrap' }}
          scroll={{ x: phone ? 'max-content' : 900 }}
          showSorterTooltip={false}
          locale={{ emptyText: onlyBehind ? 'Không chi nhánh nào dưới mốc' : 'Không có dữ liệu' }}
          onRow={(r) => ({ onClick: () => setOpenCode(r.code), style: { cursor: 'pointer' } })}
          columns={[
            { title: 'Mã', dataIndex: 'code', render: (v: string) => <b>{v}</b> },
            { title: 'Tên', dataIndex: 'name', responsive: ['md'], onCell: () => ({ style: { whiteSpace: 'normal' } }) },
            { title: 'Ngày', dataIndex: 'revenueDay', align: 'right', responsive: ['md'], sorter: (a, b) => (a.revenueDay ?? -1) - (b.revenueDay ?? -1), render: (v: number | null, r) => (v === null ? <Tag style={{ marginInlineEnd: 0 }}>Chưa có sổ thu</Tag> : v === 0 && r.waitingDay > 0 ? <Tag color="warning" style={{ marginInlineEnd: 0 }}>Chờ duyệt</Tag> : money(v)) },
            { title: 'Tháng', dataIndex: 'revenueMonth', align: 'right', render: money, responsive: ['md'], sorter: (a, b) => a.revenueMonth - b.revenueMonth },
            { title: 'KPI', dataIndex: 'target', align: 'right', render: money, responsive: ['md'] },
            {
              title: 'Đạt',
              key: 'reached',
              defaultSortOrder: 'ascend', // the branches that need help first
              sorter: (a, b) => a.reached - b.reached,
              render: (_: unknown, r) => (
                <Space size={6}>
                  <span className="hide-on-phone">
                    <Progress
                      percent={Math.round(r.reached * 100)}
                      size={[60, 8]}
                      showInfo={false}
                      strokeColor={paceColor(r.status, token)}
                    />
                  </span>
                  {/* One decimal, as the colour is decided: 69,9% and 70,1% must not both read "70%". */}
                  <span style={{ minWidth: 42, display: 'inline-block' }}>{pct1(r.reached)}</span>
                  <Tag color={PACE[r.status].color} icon={PACE[r.status].icon} style={{ marginInlineEnd: 0 }}>
                    {PACE[r.status].text}
                  </Tag>
                </Space>
              ),
            },
            {
              title: 'Còn thiếu',
              dataIndex: 'remaining',
              align: 'right',
              sorter: (a, b) => a.remaining - b.remaining,
              render: (v: number) => (v > 0 ? money(v) : <Tag color="success">Đã đạt</Tag>),
            },
            {
              title: 'Cần/ngày',
              key: 'need',
              align: 'right',
              responsive: ['md'],
              render: (_: unknown, r) => (r.needPerDay === null || r.remaining === 0 ? '—' : money(r.needPerDay)),
            },
            {
              title: 'Dự kiến',
              key: 'forecast',
              align: 'right',
              responsive: ['md'],
              sorter: (a, b) => a.forecastReached - b.forecastReached,
              render: (_: unknown, r) => (
                <span style={{ color: r.forecastReached >= 1 ? token.colorSuccess : r.forecastReached >= 0.9 ? token.colorWarning : token.colorError }}>
                  {pct1(r.forecastReached)}
                </span>
              ),
            },
          ]}
        />
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: '8px 0 0' }}>
          "Đúng tiến độ" = đạt ít nhất {pct1(pace)} KPI tháng (ngày {dayjs(date).date()}/{dayjs(date).daysInMonth()}); "Hơi chậm" = thiếu
          dưới 10% so với mức đó; "Chậm" = thiếu nhiều hơn. "Dự kiến" = % KPI đạt được cuối tháng nếu giữ doanh thu trung bình mỗi ngày như hiện tại.
          Ngưỡng là đề xuất, chờ khách chốt.
        </Typography.Paragraph>
      </Card>

      <BranchSalesDrawer
        branch={month.find((m) => m.code === openCode) ?? null}
        all={month}
        days={days}
        date={date}
        pace={pace}
        onClose={() => setOpenCode(null)}
      />
    </Space>
  );
}

/** `exact`: the amount in đồng, shown on hover over the big number. */
function Stat({ title, value, exact, children }: { title: string; value: ReactNode; exact?: number; children?: ReactNode }) {
  const { token } = theme.useToken();
  return (
    <Card size="small" style={{ height: '100%' }}>
      <Typography.Text type="secondary" style={{ fontSize: 12, letterSpacing: 0.4 }}>
        {title.toUpperCase()}
      </Typography.Text>
      <div style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.3, color: token.colorText }} title={exact === undefined ? undefined : vndExact(exact)}>
        {value}
      </div>
      <div style={{ fontSize: 12, color: token.colorTextSecondary }}>{children}</div>
    </Card>
  );
}

function RankList({ rows, onOpen }: { rows: BranchMonth[]; onOpen: (code: string) => void }) {
  return (
    <Rows>
      {rows.map((r) => (
        <RowItem key={r.code}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
            <a onClick={() => onOpen(r.code)} style={{ color: 'inherit' }}>
              <b>{r.code}</b> · {r.name}
            </a>
            <Tag color={PACE[r.status].color} style={{ marginInlineEnd: 0 }}>
              {pct1(r.reached)}
            </Tag>
          </div>
        </RowItem>
      ))}
    </Rows>
  );
}

/** Progress to the month's KPI, with a tick where the month should be by the day chosen (even pace). */
function PaceBar({ reached, pace }: { reached: number; pace: number }) {
  const { token } = theme.useToken();
  const color = paceColor(paceStatus(reached, pace), token);
  return (
    <div style={{ position: 'relative', height: 8, borderRadius: 4, background: token.colorFillSecondary, margin: '4px 0 6px' }}>
      <div style={{ width: `${Math.min(100, reached * 100)}%`, height: '100%', borderRadius: 4, background: color }} />
      <div
        title={`Mốc phải đạt: ${pct1(pace)}`}
        style={{
          position: 'absolute',
          left: `calc(${Math.min(100, pace * 100)}% - 1px)`,
          top: -3,
          width: 2,
          height: 14,
          borderRadius: 1,
          background: token.colorText,
        }}
      />
    </div>
  );
}
