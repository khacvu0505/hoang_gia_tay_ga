import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Col, DatePicker, Drawer, Empty, Row, Segmented, Space, Spin, Switch, Table, Tag, theme, Tooltip, Typography } from 'antd';
import { ShopOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { api } from '../api';
import { mayOpen, useMe } from '../auth/auth';
import { go } from '../App';
import { StaffLink } from '../search/staffLink';
import { useThemeMode } from '../theme';
import { SegmentedBar } from '../charts/SegmentedBar';
import type { TrendPoint } from '../charts/TrendChart';
import { STATUS_LABEL, statusColors, type StatusKey } from '../charts/palette';
import { KPIS, type DayRow, type Kpi, type KpiContext } from '../dashboard/kpis';
import {
  buildAttention,
  D,
  loadAttendanceDay,
  todayAndPrev,
  type BranchDay,
  type Meta,
  type TopLate,
} from '../dashboard/attendanceDay';
import {
  CARD_LIST,
  dayInRange,
  filterPeople,
  hasProblem,
  PEOPLE_FILTERS,
  problemsFirst,
  readAttendanceLink,
  type PeopleFilter,
  type Person,
} from '../dashboard/dayLists';
import { companyClosedReason, loadClosures, type Closure } from '../closures/closures';
import { AttendanceNoteLine, AttentionList, KpiCard, RowItem, Rows } from '../dashboard/parts';
import { dayPresets, rangePresets } from '../dashboard/datePresets';
import { loadLayout, saveLayout } from '../dashboard/kpiLayout';
import { MIN_WEEKS, trendPoints } from '../dashboard/trend';
// The layout popup (with the drag library) downloads the first time it is opened.
const KpiLayoutModal = lazy(() => import('../dashboard/KpiLayoutModal').then((m) => ({ default: m.KpiLayoutModal })));

// Recharts is big; the chart is below the fold, so it loads on its own.
const TrendChart = lazy(() => import('../charts/TrendChart').then((m) => ({ default: m.TrendChart })));

const fmt = (d: string) => dayjs(d).format('DD/MM/YYYY');

export function DashboardPage() {
  const me = useMe();
  const scope = me.branch ? '' : ', tất cả chi nhánh'; // a trưởng cửa hàng only gets their own store
  const { token } = theme.useToken();
  const { dark } = useThemeMode();
  const colors = statusColors(dark);

  const [meta, setMeta] = useState<Meta | undefined>(undefined);
  const [date, setDate] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [closures, setClosures] = useState<Closure[]>([]); // Lịch nghỉ chi nhánh, to name a whole-company closed day

  // "Chi tiết ngày …": data for the chosen date.
  const [days14, setDays14] = useState<DayRow[]>([]);
  const [branches, setBranches] = useState<BranchDay[]>([]);
  const [late7, setLate7] = useState<TopLate[]>([]);
  const [openErrors, setOpenErrors] = useState(0);
  const [loadingDay, setLoadingDay] = useState(false);

  // "Theo thời gian".
  const [range, setRange] = useState<[string, string] | null>(null);
  const [grain, setGrain] = useState<'day' | 'week'>('day');
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [trend, setTrend] = useState<DayRow[]>([]);
  const [top, setTop] = useState<TopLate[]>([]);

  // Statistic cards chosen in this browser.
  const [kpiKeys, setKpiKeys] = useState<string[]>(() => loadLayout());
  const [editingLayout, setEditingLayout] = useState(false);
  const [layoutUsed, setLayoutUsed] = useState(false);

  const [onlyProblems, setOnlyProblems] = useState(false);
  const branchTable = useRef<HTMLDivElement>(null);

  // Drill-down: the people of one branch (a table row) or of the whole company (a card). null = drawer shut.
  const [drawer, setDrawer] = useState<BranchDay | 'company' | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null); // null = loading
  const [peopleFilter, setPeopleFilter] = useState<PeopleFilter>('all');

  useEffect(() => {
    api<Meta>('/dashboard/meta')
      .then((m) => {
        setMeta(m);
        if (m) {
          setDate((d) => d ?? dayInRange(readAttendanceLink(window.location.hash).date, m));
          const from = dayjs(m.lastDate).subtract(13, 'day');
          setRange([(from.isBefore(m.firstDate) ? dayjs(m.firstDate) : from).format(D), m.lastDate]);
        }
      })
      .catch((e: Error) => setErr(e.message));
    loadClosures().then(setClosures, () => undefined); // optional: without it the page keeps the plain wording
  }, []);

  useEffect(() => {
    if (!date) return;
    let stale = false;
    setLoadingDay(true);
    loadAttendanceDay(date)
      .then((day) => {
        if (stale) return;
        setDays14(day.days14);
        setBranches(day.branches);
        setLate7(day.late7);
        setOpenErrors(day.openErrors);
        setErr(null);
      })
      .catch((e: Error) => !stale && setErr(e.message))
      .finally(() => !stale && setLoadingDay(false));
    return () => {
      stale = true; // a newer date was picked; ignore this answer
    };
  }, [date]);

  useEffect(() => {
    if (!range) return;
    let stale = false;
    Promise.all([
      api<DayRow[]>(`/dashboard/days?from=${range[0]}&to=${range[1]}`),
      api<TopLate[]>(`/dashboard/top-late?from=${range[0]}&to=${range[1]}&limit=5`),
    ])
      .then(([t, tp]) => {
        if (stale) return;
        setTrend(t);
        setTop(tp);
      })
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, [range]);

  useEffect(() => {
    if (!drawer || !date) return;
    let stale = false;
    setPeople(null);
    api<Person[]>(`/dashboard/people?date=${date}${drawer === 'company' ? '' : `&branchId=${drawer.branchId}`}`)
      .then((p) => !stale && setPeople(p))
      .catch((e: Error) => {
        if (stale) return;
        setPeople([]);
        setErr(e.message);
      });
    return () => {
      stale = true;
    };
  }, [drawer, date]);

  // Links: ?date= (after an upload), ?list= (cards on Tổng quan), ?branch= (search; waits until the branch list is in).
  useEffect(() => {
    const openFromHash = () => {
      const link = readAttendanceLink(window.location.hash);
      if (!meta || Object.keys(link).length === 0) return;
      const b = link.branchId ? branches.find((x) => x.branchId === link.branchId) : undefined;
      if (link.branchId && !b) return;
      if (link.date) setDate(dayInRange(link.date, meta));
      if (b || link.list) {
        setPeopleFilter(link.list ?? 'all');
        setDrawer(b ?? 'company');
      }
      history.replaceState(null, '', '#/attendance'); // so a refresh does not open it again
    };
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
    return () => window.removeEventListener('hashchange', openFromHash);
  }, [branches, meta]);

  // Week view needs MIN_WEEKS weeks WITH data.
  const weekOk = useMemo(() => trendPoints(trend, 'week').length >= MIN_WEEKS, [trend]);
  const shownGrain = grain === 'week' && weekOk ? 'week' : 'day';
  const trendData: TrendPoint[] = useMemo(() => trendPoints(trend, shownGrain), [trend, shownGrain]);
  const rangeLabel = range ? `${dayjs(range[0]).format('DD/MM')}–${dayjs(range[1]).format('DD/MM')}` : '';

  if (meta === undefined && !err) return <Spin style={{ display: 'block', margin: '80px auto' }} />;
  if (meta === null) {
    return (
      <Empty description="Chưa có số liệu tổng hợp. Hãy nhập file chấm công.">
        <a onClick={() => go('upload')}>Nhập chấm công</a>
      </Empty>
    );
  }

  const { today, prev } = todayAndPrev(days14, date);
  const kpiCtx: KpiContext | null = today ? { today, prev, openErrors } : null;
  const kpis = kpiKeys.map((k) => KPIS.find((x) => x.key === k)).filter((k): k is Kpi => !!k);

  const attention = buildAttention({ branches, late7, openErrors });

  const disabledDate = (d: Dayjs) => !meta || d.isBefore(meta.firstDate, 'day') || d.isAfter(meta.lastDate, 'day');
  const drawerBranch = drawer === 'company' ? null : drawer;
  const branchName = new Map(branches.map((b) => [b.code, b.name]));
  const shownPeople = filterPeople(people ?? [], peopleFilter);
  const problemCount = branches.filter(hasProblem).length;
  const shownBranches = problemsFirst(onlyProblems ? branches.filter(hasProblem) : branches);

  function openCard(key: string) {
    const list = CARD_LIST[key];
    if (list) {
      setPeopleFilter(list);
      setDrawer('company');
    } else if (key === 'openErrors') go('errors');
    else branchTable.current?.scrollIntoView({ behavior: 'smooth' }); // chi nhánh chưa gửi: they are on top of the table
  }

  return (
    <Space orientation="vertical" size={24} style={{ width: '100%' }}>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}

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
          <Typography.Text type="secondary" style={{ fontSize: 12, letterSpacing: 0.5 }}>
            {dayjs().format('DD/MM/YYYY')} · giờ Việt Nam (GMT+7)
          </Typography.Text>
          <Typography.Title level={3} style={{ margin: '2px 0 0' }}>
            Chấm công
          </Typography.Title>
          <Typography.Text type="secondary">
            Đang xem số liệu ngày <b>{date ? fmt(date) : '—'}</b>
            {date === meta?.lastDate ? ' (mới nhất)' : ''} · <a onClick={() => go('upload')}>File đã tải</a>
          </Typography.Text>
          {/* The "why not today" line only makes sense on the newest day; on an older day offer the way back. */}
          {date && meta && date !== meta.lastDate ? (
            <div style={{ marginTop: 4, fontSize: 13 }}>
              <a onClick={() => setDate(meta.lastDate)}>← Về ngày mới nhất ({fmt(meta.lastDate)})</a>
            </div>
          ) : (
            <AttendanceNoteLine lastDate={meta?.lastDate} />
          )}
        </div>
        <DatePicker
          allowClear={false}
          value={date ? dayjs(date) : null}
          format="DD/MM/YYYY"
          disabledDate={disabledDate}
          presets={meta ? dayPresets(meta) : undefined}
          onChange={(d) => d && setDate(d.format(D))}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: -8 }}>
        <Typography.Text type="secondary">Số liệu ngày <b>{date ? fmt(date) : '—'}</b></Typography.Text>
        <Button
          size="small"
          onClick={() => {
            setLayoutUsed(true);
            setEditingLayout(true);
          }}
        >
          Chỉnh bố cục
        </Button>
      </div>
      {layoutUsed && (
        <Suspense fallback={null}>
          <KpiLayoutModal
            open={editingLayout}
            value={kpiKeys}
            onCancel={() => setEditingLayout(false)}
            onSave={(keys) => {
              setKpiKeys(saveLayout(keys));
              setEditingLayout(false);
            }}
          />
        </Suspense>
      )}
      <Row gutter={[16, 16]}>
        {kpiCtx
          ? kpis.map((k, i) => (
              // Phones: 2 per row; an odd last card takes the whole row instead of sitting alone at half width.
              <Col key={k.key} xs={i === kpis.length - 1 && kpis.length % 2 === 1 ? 24 : 12} md={8} xl={{ flex: '1 1 180px' }}>
                <KpiCard kpi={k} ctx={kpiCtx} onOpen={() => openCard(k.key)} />
              </Col>
            ))
          : !loadingDay && (
              <Col span={24}>
                <Card size="small">
                  <Empty
                    description={
                      date && companyClosedReason(closures, date)
                        ? `Ngày ${fmt(date)}: cả công ty nghỉ (${companyClosedReason(closures, date)}).`
                        : `Ngày ${date ? fmt(date) : ''} không có dữ liệu.`
                    }
                  />
                </Card>
              </Col>
            )}
      </Row>

      <section>
        <Typography.Title level={4} style={{ marginBottom: 0 }}>
          Chi tiết ngày {date ? fmt(date) : ''}
        </Typography.Title>
        <Typography.Text type="secondary">Cần chú ý, chi nhánh và nhân viên của ngày đang chọn</Typography.Text>
        <Row gutter={[16, 16]} style={{ marginTop: 12 }}>
          <Col xs={24} lg={10}>
            <Card title="Cần chú ý" size="small" style={{ height: '100%' }} loading={loadingDay}>
              <AttentionList items={attention} />
            </Card>
          </Col>
          <Col xs={24} lg={14}>
            {/* Natural height: stretching it to "Cần chú ý" beside it left a big empty box under the bar. */}
            <Card title="Trạng thái nhân viên" size="small" loading={loadingDay} extra={today ? <Typography.Text type="secondary">{today.staffTotal} nhân viên</Typography.Text> : null}>
              {today ? (
                <>
                  <SegmentedBar
                    parts={(['on_time', 'late', 'absent'] as StatusKey[]).map((k) => ({
                      key: k,
                      label: STATUS_LABEL[k],
                      value: k === 'on_time' ? today.present - today.late : k === 'late' ? today.late : today.absent,
                      color: colors[k],
                    }))}
                  />
                  <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
                    Về sớm: <b>{today.early}</b> · Thiếu giờ ra: <b>{today.missingOut}</b>
                  </Typography.Paragraph>
                </>
              ) : (
                <Typography.Text type="secondary">Chưa có dữ liệu</Typography.Text>
              )}
            </Card>
          </Col>
          <Col span={24} ref={branchTable}>
            <Card
              title="Theo chi nhánh"
              size="small"
              extra={
                <label style={{ cursor: 'pointer' }}>
                  <span style={{ marginInlineEnd: 8 }}>
                    Chỉ nơi có vấn đề ({problemCount})
                  </span>
                  <Switch size="small" checked={onlyProblems} onChange={setOnlyProblems} />
                </label>
              }
            >
              <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
                Nơi nhiều trễ và vắng xếp trước. Bấm một dòng để xem từng người.
              </Typography.Paragraph>
              <Table
                size="small"
                rowKey="branchId"
                loading={loadingDay}
                dataSource={shownBranches}
                pagination={false}
                showSorterTooltip={false}
                locale={{ emptyText: onlyProblems ? 'Không chi nhánh nào có vấn đề' : 'Không có dữ liệu' }}
                scroll={{ x: true }}
                onRow={(b) => ({
                  onClick: () => {
                    setPeopleFilter('all');
                    setDrawer(b);
                  },
                  style: { cursor: 'pointer' },
                })}
                columns={[
                  { title: 'Chi nhánh', dataIndex: 'code', sorter: (a, b) => a.code.localeCompare(b.code), render: (v: string) => <b>{v}</b> },
                  { title: 'Tên', dataIndex: 'name', responsive: ['md'] },
                  {
                    title: 'Có mặt',
                    key: 'present',
                    width: 220,
                    responsive: ['sm'],
                    render: (_: unknown, b: BranchDay) =>
                      b.sourceStatus === 'closed' ? (
                        <Typography.Text type="secondary">—</Typography.Text>
                      ) : (
                        <Meter value={b.present} total={b.staffTotal} color={colors.on_time} track={token.colorFillSecondary} />
                      ),
                  },
                  { title: 'Trễ', dataIndex: 'late', ...countColumn('late') },
                  { title: 'Vắng', dataIndex: 'absent', ...countColumn('absent') },
                  { title: 'Về sớm', dataIndex: 'early', ...countColumn('early'), responsive: ['md'] },
                  { title: 'Thiếu giờ ra', dataIndex: 'missingOut', ...countColumn('missingOut'), responsive: ['md'] },
                  {
                    title: 'Dữ liệu',
                    dataIndex: 'sourceStatus',
                    render: (s: BranchDay['sourceStatus'], b: BranchDay) =>
                      s === 'closed' ? (
                        <Tooltip title="Đã đặt trong Lịch nghỉ chi nhánh: không tính vắng, không báo chưa gửi">
                          <Tag>Nghỉ · {b.closedReason}</Tag>
                        </Tooltip>
                      ) : s === 'received' ? (
                        <Tag color="success">✓ Đã nhận</Tag>
                      ) : (
                        <Tag color="warning">⚠ Chưa nhận</Tag>
                      ),
                  },
                ]}
              />
            </Card>
          </Col>
        </Row>
      </section>

      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Typography.Title level={4} style={{ marginBottom: 0 }}>
              Theo thời gian
            </Typography.Title>
            <Typography.Text type="secondary">Xu hướng trễ và vắng trong khoảng đã chọn</Typography.Text>
          </div>
          <Space wrap>
            <DatePicker.RangePicker
              allowClear={false}
              format="DD/MM/YYYY"
              disabledDate={disabledDate}
              presets={meta ? rangePresets(meta) : undefined}
              value={range ? [dayjs(range[0]), dayjs(range[1])] : null}
              onChange={(v) => v?.[0] && v[1] && setRange([v[0].format(D), v[1].format(D)])}
            />
            <Segmented
              value={shownGrain}
              onChange={(v) => setGrain(v as 'day' | 'week')}
              options={[
                { value: 'day', label: 'Ngày' },
                {
                  value: 'week',
                  disabled: !weekOk,
                  label: (
                    <Tooltip title={weekOk ? undefined : `Cần số liệu của ít nhất ${MIN_WEEKS} tuần để so sánh theo tuần`}>
                      <span>Tuần</span>
                    </Tooltip>
                  ),
                },
              ]}
            />
          </Space>
        </div>
        <Row gutter={[16, 16]} style={{ marginTop: 12 }}>
          <Col xs={24} lg={16}>
            <Card
              title="Trễ và vắng"
              size="small"
              // Same height as "Trễ nhiều nhất" beside it; the chart grows to fill.
              style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
              styles={{ body: { flex: 1, display: 'flex', flexDirection: 'column', gap: 8 } }}
              extra={
                <Segmented
                  size="small"
                  value={view}
                  onChange={(v) => setView(v as 'chart' | 'table')}
                  options={[
                    { value: 'chart', label: 'Biểu đồ' },
                    { value: 'table', label: 'Bảng' },
                  ]}
                />
              }
            >
              {trendData.length === 0 ? (
                <Empty description="Không có số liệu trong khoảng này" />
              ) : view === 'chart' ? (
                <>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {shownGrain === 'day'
                      ? 'Số người đi trễ / vắng mỗi ngày' + scope
                      : 'Trung bình số người đi trễ / vắng mỗi ngày có dữ liệu trong tuần' + scope}
                  </Typography.Text>
                  <div style={{ flex: 1, minHeight: 280 }}>
                    <Suspense fallback={<Spin style={{ display: 'block', margin: '100px auto' }} />}>
                      <TrendChart data={trendData} grain={shownGrain} mark={shownGrain === 'day' && date ? dayjs(date).format('DD/MM') : undefined} />
                    </Suspense>
                  </div>
                </>
              ) : (
                <Table
                  size="small"
                  rowKey="label"
                  dataSource={trendData}
                  pagination={false}
                  scroll={{ y: 280 }}
                  columns={[
                    { title: shownGrain === 'day' ? 'Ngày' : 'Tuần', dataIndex: 'label' },
                    ...(shownGrain === 'week' ? [{ title: 'Số ngày', dataIndex: 'days', align: 'right' as const }] : []),
                    { title: shownGrain === 'day' ? STATUS_LABEL.late : `${STATUS_LABEL.late} (TB/ngày)`, dataIndex: 'late', align: 'right' },
                    { title: shownGrain === 'day' ? STATUS_LABEL.absent : `${STATUS_LABEL.absent} (TB/ngày)`, dataIndex: 'absent', align: 'right' },
                  ]}
                />
              )}
            </Card>
          </Col>
          <Col xs={24} lg={8}>
            <Card
              title="Trễ nhiều nhất"
              size="small"
              style={{ height: '100%' }}
              extra={<Typography.Text type="secondary">{rangeLabel}</Typography.Text>}
            >
              {top.length === 0 ? (
                <Typography.Text type="secondary">Không ai đi trễ trong khoảng này.</Typography.Text>
              ) : (
                <Rows>
                  {top.map((t, i) => (
                    <RowItem key={t.staffId}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            {i + 1}. <StaffLink id={t.staffId}>{t.name}</StaffLink>
                          </div>
                          <div style={{ fontSize: 13, marginTop: 2 }}>
                            <ShopOutlined style={{ marginRight: 6, opacity: 0.6 }} />
                            <b>{t.branchCode}</b> · {t.branchName}
                          </div>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {t.code} · tổng {t.lateMin} phút
                          </Typography.Text>
                        </div>
                        <b style={{ whiteSpace: 'nowrap' }}>{t.lateDays} lần</b>
                      </div>
                    </RowItem>
                  ))}
                </Rows>
              )}
            </Card>
          </Col>
        </Row>
      </section>

      <Drawer
        open={drawer !== null}
        onClose={() => setDrawer(null)}
        size={820} // the widest list (Có mặt, whole company) fits; a phone still gets its full width
        title={drawer ? `${drawerBranch ? `${drawerBranch.code} – ${drawerBranch.name}` : (me.branch?.name ?? 'Toàn công ty')} · ${date ? fmt(date) : ''}` : ''}
      >
        {drawerBranch?.sourceStatus === 'closed' && (
          <Alert
            style={{ marginBottom: 12 }}
            type={drawerBranch.closedPunchStaff > 0 ? 'warning' : 'info'}
            showIcon
            title={`Chi nhánh nghỉ ngày này (${drawerBranch.closedReason ?? ''}): không tính vắng.`}
            description={
              drawerBranch.closedPunchStaff > 0
                ? `Có ${drawerBranch.closedPunchStaff} người vẫn chấm công, nhưng không được tính. Nếu chi nhánh thật ra có mở cửa, hãy sửa trong Lịch nghỉ chi nhánh.`
                : undefined
            }
            action={mayOpen(me.role, 'closures') ? <a onClick={() => go('closures')}>Lịch nghỉ ›</a> : undefined}
          />
        )}
        {/* Buttons, not a Segmented: seven choices must wrap on a phone. */}
        <Space wrap size={[8, 8]} style={{ marginBottom: 12 }}>
          {PEOPLE_FILTERS.map((f) => (
            <Button
              key={f.key}
              size="small"
              type={f.key === peopleFilter ? 'primary' : 'default'}
              aria-pressed={f.key === peopleFilter}
              onClick={() => setPeopleFilter(f.key)}
            >
              {f.label}
              {people ? ` (${filterPeople(people, f.key).length})` : ''}
            </Button>
          ))}
        </Space>
        <Table
          size="small"
          rowKey="staffId"
          loading={people === null}
          dataSource={shownPeople}
          pagination={false}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: people === null ? ' ' : 'Không có ai' }}
          columns={[
            { title: 'Mã', dataIndex: 'code', width: 80, responsive: ['sm'] },
            { title: 'Tên', key: 'name', render: (_: unknown, p: Person) => <StaffLink id={p.staffId}>{p.name}</StaffLink> },
            ...(drawer === 'company'
              ? [
                  {
                    title: 'Chi nhánh',
                    dataIndex: 'branchCode',
                    render: (v: string) => (
                      <div title={branchName.get(v)}>
                        {v}
                        <div className="hide-on-phone" style={{ fontSize: 12, maxWidth: 170, color: token.colorTextSecondary }}>
                          {branchName.get(v)}
                        </div>
                      </div>
                    ),
                  },
                ]
              : []),
            // Every row of a one-status list says the same thing: leave the column out, so the minutes fit on a phone.
            ...(peopleFilter === 'late' || peopleFilter === 'absent' || peopleFilter === 'on_time'
              ? []
              : [{ title: 'Trạng thái', dataIndex: 'status', render: (s: StatusKey) => <StatusDot status={s} color={colors[s]} /> }]),
            // Minutes come before the times so they show on a phone; a column with nothing in it is left out.
            ...minuteColumns.filter((c) => shownPeople.some((p) => p[c.dataIndex] > 0)),
            { title: 'Vào', dataIndex: 'firstIn', render: (v: string | null) => v ?? '—' },
            {
              title: 'Ra',
              key: 'out',
              render: (_: unknown, p: Person) => (p.missingOut ? <Tag color="warning">Thiếu</Tag> : (p.lastOut ?? '—')),
            },
          ]}
        />
      </Drawer>
    </Space>
  );
}

const minutes = (v: number) => (v ? `${v} phút` : '');
const minuteColumns = [
  { title: 'Trễ', dataIndex: 'lateMin' as const, align: 'right' as const, render: minutes },
  { title: 'Về sớm', dataIndex: 'earlyMin' as const, align: 'right' as const, render: minutes },
];

/** A count column of the branch table: biggest first when clicked, zeros in grey so the others stand out. */
function countColumn(key: 'late' | 'absent' | 'early' | 'missingOut') {
  return {
    align: 'right' as const,
    sorter: (a: BranchDay, b: BranchDay) => a[key] - b[key],
    sortDirections: ['descend' as const, 'ascend' as const],
    render: (n: number) => (n === 0 ? <Typography.Text type="secondary" style={{ opacity: 0.5 }}>0</Typography.Text> : <b>{n}</b>),
  };
}

function Meter({ value, total, color, track }: { value: number; total: number; color: string; track: string }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} title={`${value}/${total}`}>
      <div style={{ flex: 1, height: 8, borderRadius: 4, background: track, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 4 }} />
      </div>
      <span style={{ minWidth: 44, textAlign: 'right' }}>
        {value}/{total}
      </span>
    </div>
  );
}

function StatusDot({ status, color }: { status: StatusKey; color: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span style={{ width: 8, height: 8, borderRadius: 4, background: color }} />
      {STATUS_LABEL[status]}
    </span>
  );
}
