// Tổng quan (company): what the chairman opens from the morning message. One look at every module and every data
// source. Only attendance is built; the other modules say what they will show, with no numbers.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Col, Empty, Row, Space, Tag, theme, Typography } from 'antd';
import { ArrowRightOutlined, ShopOutlined, TeamOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api } from '../api';
import { go } from '../App';
import { buildAttention, loadAttendanceDay, todayAndPrev, type Attention, type AttendanceDay, type Meta } from '../dashboard/attendanceDay';
import { CARD_LIST } from '../dashboard/dayLists';
import { KPIS } from '../dashboard/kpis';
import { AttendanceNoteLine, AttentionList, greeting, KpiCard, RowItem, Rows } from '../dashboard/parts';
import { behindBranches, branchMonth, paceOn, paceStatus, pct1, money, type BranchMonth, vndExact } from '../sales/sampleSales';
import { useSampleSales } from '../sales/useSampleSales';
import { approvalReminder, useDataMonthTargets, useKpiStore } from '../sales/kpiTargets';

const fmt = (d: string) => dayjs(d).format('DD/MM/YYYY');
const HEADLINE_KPIS = ['present', 'late', 'absent', 'early']; // attendance numbers shown on the company page

export function OverviewPage() {
  const { token } = theme.useToken();
  const [meta, setMeta] = useState<Meta | undefined>(undefined);
  const [day, setDay] = useState<AttendanceDay | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const sales = useSampleSales();
  const { targets, approved: kpiApproved } = useDataMonthTargets(sales.branches, sales.lastDate);
  const salesMonth = useMemo(
    () => (sales.branches && sales.lastDate ? branchMonth(sales.branches, sales.days, sales.lastDate, targets, sales.todayFraction) : null),
    [sales.branches, sales.days, sales.lastDate, targets, sales.todayFraction],
  );
  const { approvals } = useKpiStore();
  // Real today (not the data day): the reminder is about planning next month.
  const remind = approvalReminder(dayjs().format('YYYY-MM-DD'), approvals);
  const kpiAttention: Attention[] = remind
    ? [
        {
          key: `kpi-${remind.month}`,
          tag: 'KPI',
          tagColor: 'processing',
          text: `Tháng ${dayjs(`${remind.month}-01`).format('MM/YYYY')} chưa chốt chỉ tiêu KPI (còn ${remind.daysLeft} ngày)`,
          open: () => go('kpi-targets', `month=${remind.month}`),
        },
      ]
    : [];
  // Sales sketch items go after the attendance ones, in blue with "mẫu": the numbers are not real yet.
  const salesAttention: Attention[] = (salesMonth && sales.lastDate ? behindBranches(salesMonth) : []).map((m) => ({
    key: `sales-${m.code}`,
    tag: 'KD',
    tagColor: 'processing',
    text: `${m.code} · ${m.name}: chậm KPI — đạt ${pct1(m.reached)}, cần ${pct1(paceOn(sales.lastDate!, sales.todayFraction))}; còn thiếu ${money(m.remaining)}`,
    open: () => go('sales', `branch=${m.code}`),
  }));

  useEffect(() => {
    let stale = false;
    api<Meta>('/dashboard/meta')
      .then(async (m) => {
        if (stale) return;
        setMeta(m);
        if (m) {
          const d = await loadAttendanceDay(m.lastDate);
          if (!stale) setDay(d);
        }
      })
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, []);

  if (meta === null) {
    return (
      <Empty description="Chưa có số liệu. Hãy nhập file chấm công.">
        <a onClick={() => go('upload')}>Nhập chấm công</a>
      </Empty>
    );
  }

  const date = meta?.lastDate ?? null;
  const { today, prev } = day ? todayAndPrev(day.days14, date) : { today: null, prev: null };
  const ctx = today && day ? { today, prev, openErrors: day.openErrors } : null;
  const received = day?.branches.filter((b) => b.sourceStatus === 'received').length ?? 0;
  const branchTotal = day?.branches.filter((b) => b.staffTotal > 0).length ?? 0; // closed branches have no staff rows
  const closedCount = day?.branches.filter((b) => b.sourceStatus === 'closed').length ?? 0;

  return (
    <Space orientation="vertical" size={24} style={{ width: '100%' }}>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}

      <div
        style={{
          padding: '20px 24px',
          borderRadius: token.borderRadiusLG,
          background: `linear-gradient(110deg, ${token.colorPrimaryBg}, ${token.colorBgContainer})`,
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <Typography.Text type="secondary" style={{ fontSize: 12, letterSpacing: 0.5 }}>
          {dayjs().format('DD/MM/YYYY')} · giờ Việt Nam (GMT+7)
        </Typography.Text>
        <Typography.Title level={3} style={{ margin: '2px 0 0' }}>
          {greeting()}
        </Typography.Title>
        <Typography.Text type="secondary">
          Chấm công mới nhất: <b>{date ? fmt(date) : '—'}</b> · Bán hàng (mẫu): <b>hôm nay, đến {sales.nowLabel}</b>
        </Typography.Text>
        <AttendanceNoteLine lastDate={date} />
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card title="Cần chú ý" size="small" style={{ height: '100%' }} loading={!day} extra={<Typography.Text type="secondary">mọi bộ phận</Typography.Text>}>
            {day && <AttentionList items={[...buildAttention(day), ...salesAttention, ...kpiAttention]} />}
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title="Trạng thái dữ liệu" size="small" style={{ height: '100%' }} loading={!day}>
            <Rows>
              <SourceRow
                name="Chấm công"
                status={
                  received === branchTotal ? (
                    <Tag color="success">✓ Đủ {received}/{branchTotal} chi nhánh</Tag>
                  ) : (
                    <Tag color="warning">⚠ Thiếu {branchTotal - received}/{branchTotal} chi nhánh</Tag>
                  )
                }
                detail={
                  <>
                    Ngày mới nhất {date ? fmt(date) : '—'}
                    {closedCount > 0 ? ` · ${closedCount} chi nhánh nghỉ` : ''}
                    {day?.lastUpload ? ` · nhập lúc ${dayjs(day.lastUpload).format('HH:mm DD/MM')}` : ''} ·{' '}
                    <a onClick={() => go('upload')}>Nhập chấm công</a>
                  </>
                }
              />
              <SourceRow name="Bán hàng (KiotViet)" status={<Tag>Chưa kết nối</Tag>} detail="Giai đoạn sau" />
              <SourceRow name="Báo cáo chi nhánh" status={<Tag>Chưa kết nối</Tag>} detail="Giai đoạn sau" />
            </Rows>
          </Card>
        </Col>
      </Row>

      <section>
        <Typography.Title level={4} style={{ marginBottom: 12 }}>
          Theo bộ phận
        </Typography.Title>
        <Space orientation="vertical" size={16} style={{ width: '100%' }}>
          <Card
            size="small"
            title={
              <Space>
                <TeamOutlined /> Chấm công
              </Space>
            }
            extra={
              <Button type="link" onClick={() => go('attendance')}>
                Xem chi tiết <ArrowRightOutlined />
              </Button>
            }
            loading={!day}
          >
            {ctx ? (
              <Row gutter={[16, 16]}>
                {HEADLINE_KPIS.map((k) => KPIS.find((x) => x.key === k)!).map((k) => (
                  <Col key={k.key} xs={12} md={6}>
                    <KpiCard kpi={k} ctx={ctx} onOpen={() => go('attendance', `list=${CARD_LIST[k.key]}`)} />
                  </Col>
                ))}
              </Row>
            ) : (
              <Typography.Text type="secondary">Ngày {date ? fmt(date) : ''} không có dữ liệu.</Typography.Text>
            )}
          </Card>

          <SalesSketchBlock month={salesMonth} lastDate={sales.lastDate} kpiApproved={kpiApproved} dayFraction={sales.todayFraction} nowLabel={sales.nowLabel} />
        </Space>
      </section>
    </Space>
  );
}

function SourceRow({ name, status, detail }: { name: string; status: ReactNode; detail: ReactNode }) {
  return (
    <RowItem>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Typography.Text strong>{name}</Typography.Text>
        {status}
      </div>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {detail}
      </Typography.Text>
    </RowItem>
  );
}

/** Kinh doanh on the company page: SAMPLE numbers (dashed border + "chưa nối KiotViet"), same source as the sales page. */
function SalesSketchBlock({
  month,
  lastDate,
  kpiApproved,
  dayFraction,
  nowLabel,
}: {
  month: BranchMonth[] | null;
  lastDate: string | null;
  kpiApproved: boolean;
  /** Today is not over: share of opening hours passed. */
  dayFraction: number;
  nowLabel: string;
}) {
  const { token } = theme.useToken();
  const sum = (k: 'revenueDay' | 'revenueMonth' | 'target') => (month ?? []).reduce((a, r) => a + r[k], 0);
  const reached = month ? sum('revenueMonth') / sum('target') : 0;
  const status = lastDate ? paceStatus(reached, paceOn(lastDate, dayFraction)) : 'ahead';
  const behind = (month ?? []).filter((m) => m.status === 'behind').length;
  const cell = (title: string, value: string, sub?: ReactNode, exact?: number) => (
    <Col xs={12} md={6}>
      <Typography.Text type="secondary" style={{ fontSize: 12, letterSpacing: 0.4 }}>
        {title.toUpperCase()}
      </Typography.Text>
      <div style={{ fontSize: 22, fontWeight: 600, color: token.colorText }} title={exact === undefined ? undefined : vndExact(exact)}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 12, color: token.colorTextSecondary }}>{sub}</div>}
    </Col>
  );
  return (
    <Card
      size="small"
      loading={!month}
      styles={{ root: { borderStyle: 'dashed' } }}
      title={
        <Space>
          <ShopOutlined /> Kinh doanh
          <Typography.Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
            chưa nối KiotViet
          </Typography.Text>
        </Space>
      }
      extra={
        <Button type="link" onClick={() => go('sales')}>
          Xem chi tiết <ArrowRightOutlined />
        </Button>
      }
    >
      {month && lastDate && (
        <Row gutter={[16, 16]}>
          {cell(`Hôm nay ${dayjs(lastDate).format('DD/MM')}`, money(sum('revenueDay')), dayFraction === 0 ? 'chưa mở cửa' : `đến ${nowLabel} · cả ${month.length} chi nhánh`, sum('revenueDay'))}
          {cell(
            `Doanh thu 01–${dayjs(lastDate).format('DD/MM')}`,
            money(sum('revenueMonth')),
            `trên KPI cả tháng ${money(sum('target'))}${kpiApproved ? '' : ' (tạm tính)'}`,
            sum('revenueMonth'),
          )}
          {cell(
            'Đã đạt KPI tháng',
            pct1(reached),
            <span style={{ color: status === 'ahead' ? token.colorSuccess : status === 'near' ? token.colorWarning : token.colorError }}>
              mốc hôm nay: {pct1(paceOn(lastDate, dayFraction))} ({status === 'ahead' ? 'đúng tiến độ' : status === 'near' ? 'hơi chậm' : 'chậm'})
            </span>,
          )}
          {cell('Chi nhánh chậm nhiều', `${behind}/${month.length}`, 'thiếu hơn 10% so với mốc hôm nay')}
        </Row>
      )}
    </Card>
  );
}
