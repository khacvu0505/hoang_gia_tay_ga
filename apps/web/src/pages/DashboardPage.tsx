// Chấm công: who came to work on one day, which branch needs a call, and whether late and absent go up or down.
import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, DatePicker, Drawer, Empty, Space, Table, Tag } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { api } from '../api';
import { go } from '../App';
import { LateAbsent } from '../charts/LateAbsent';
import { STATUS_COLOR, STATUS_LABEL, type StatusKey } from '../charts/palette';
import { useAttendanceVersion } from '../attendance';
import { companyClosedReason, loadClosures, type Closure } from '../closures/closures';
import { brandQuery, buildAttention, D, loadAttendanceDay, type BranchDay, type DayRow, type Meta, type TopLate } from '../dashboard/attendanceDay';
import { BranchDayBoard } from '../dashboard/BranchDayBoard';
import { dayInRange, filterPeople, PEOPLE_FILTERS, readAttendanceLink, type PeopleFilter, type Person } from '../dashboard/dayLists';
import { DayPanel, dayTotals } from '../dashboard/DayPanel';
import { dayPresets, rangePresets } from '../dashboard/datePresets';
import { MonthReport } from '../dashboard/MonthReport';
import { AttendanceNoteLine, AttentionList } from '../dashboard/parts';
import { MIN_WEEKS, trendPoints } from '../dashboard/trend';
import { BrandFilter, Page, PageHead, Seg } from '../look/Look';
import { phoneRows } from '../look/phoneRows';
import { AttendanceFrame, FrameBody } from '../look/Waiting';
import { brandOf } from '../sales/sales';
import { dm, weekday } from '../sales/view';
import { monthToOpen } from '../search/day';
import { StaffLink, StaffMonthCtx } from '../search/staffLink';
import { StaffSearch } from '../search/StaffSearch';
import { DAY_FORMATS } from '../text';

const fmt = (d: string) => dayjs(d).format('DD/MM/YYYY');
const vn = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const TOP = 5;

export function DashboardPage() {
  const [meta, setMeta] = useState<Meta | undefined>(undefined);
  const [date, setDate] = useState<string | null>(null);
  const [view, setView] = useState<'day' | 'month'>('day');
  const [month, setMonth] = useState<string | undefined>(); // asked for by a link
  const [brand, setBrand] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [closures, setClosures] = useState<Closure[]>([]); // Lịch nghỉ chi nhánh, to name a whole-company closed day

  // The chosen day. `loaded` = the day the numbers belong to: they stay until the new ones are here, then move together.
  const [days14, setDays14] = useState<DayRow[]>([]);
  const [branches, setBranches] = useState<BranchDay[]>([]);
  const [everyone, setEveryone] = useState<Person[]>([]); // the people of that day: names beside the branches, lists in the drawer
  const [openErrors, setOpenErrors] = useState(0);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [loadedBrand, setLoadedBrand] = useState<string | null>(null);

  // "Trễ và vắng" over a range.
  const [range, setRange] = useState<[string, string] | null>(null);
  const [grain, setGrain] = useState<'day' | 'week'>('day');
  const [trend, setTrend] = useState<DayRow[]>([]);
  const [top, setTop] = useState<TopLate[]>([]);
  const [trendOf, setTrendOf] = useState(''); // the range and brand these two belong to

  // Drill-down: the people of one branch (a table row) or of all shown branches (a number). null = drawer shut.
  const version = useAttendanceVersion(); // a day was changed in somebody's list
  const [drawer, setDrawer] = useState<BranchDay | 'company' | null>(null);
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
    setErr(null); // of the day asked for before
    Promise.all([loadAttendanceDay(date, brand), api<Person[]>(`/dashboard/people?date=${date}`)])
      .then(([day, all]) => {
        if (stale) return;
        setDays14(day.days14);
        setBranches(day.branches);
        setEveryone(all);
        setOpenErrors(day.openErrors);
        setLoaded(date);
        setLoadedBrand(brand);
      })
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true; // a newer date was picked; ignore this answer
    };
  }, [date, brand, version]);

  useEffect(() => {
    if (!range) return;
    let stale = false;
    Promise.all([
      api<DayRow[]>(`/dashboard/days?from=${range[0]}&to=${range[1]}${brandQuery(brand)}`),
      api<TopLate[]>(`/dashboard/top-late?from=${range[0]}&to=${range[1]}&limit=${TOP}${brandQuery(brand)}`),
    ])
      .then(([t, tp]) => {
        if (stale) return;
        setTrend(t);
        setTop(tp);
        setTrendOf(`${range}|${brand}`);
      })
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, [range, brand, version]);

  // Links: ?date= (after an upload), ?list= (cards on Tổng quan), ?branch= (search; waits until the branch list is in).
  useEffect(() => {
    const openFromHash = () => {
      const link = readAttendanceLink(window.location.hash);
      if (!meta || Object.keys(link).length === 0) return;
      const b = link.branchId ? branches.find((x) => x.branchId === link.branchId) : undefined;
      if (link.branchId && !b) return;
      if (link.month) {
        setMonth(link.month);
        setView('month');
      } else setView('day');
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
  const points = useMemo(() => trendPoints(trend, shownGrain), [trend, shownGrain]);

  if (meta === undefined && !err) return <AttendanceFrame />;
  if (meta === null) {
    return (
      <Page>
        <PageHead title="Chấm công" />
        <section className="hg-panel" style={{ padding: 32 }}>
          <Empty description="Chưa có số liệu. Hãy nhập file chấm công đầu tiên.">
            <a onClick={() => go('upload')}>Nhập chấm công</a>
          </Empty>
        </section>
      </Page>
    );
  }

  if (view === 'month' && meta) return <MonthReport key={month} meta={meta} first={month} onDays={() => setView('day')} />;

  const brands = [...new Set(branches.map((b) => brandOf(b.name)))];
  const mine = brand === null ? branches : branches.filter((b) => brandOf(b.name) === brand);
  const totals = dayTotals(mine);
  const average = days14.length > 1 ? days14.reduce((a, d) => a + d.absent, 0) / days14.length : null;
  // Error rows belong to no brand yet, so they are only said for the whole company.
  // People often late are not repeated here: they are in "Trễ nhiều nhất" on the same page.
  const attention = buildAttention({ branches: mine, late7: [], openErrors: brand === null ? openErrors : 0 });

  const disabledDate = (d: Dayjs) => !meta || d.isBefore(meta.firstDate, 'day') || d.isAfter(meta.lastDate, 'day');
  const drawerBranch = drawer === 'company' ? null : drawer;
  const branchName = new Map(branches.map((b) => [b.code, b.name]));
  const inside = new Set(mine.map((b) => b.code));
  // null = the numbers of the chosen day are still on their way.
  const listed = loaded === date ? everyone.filter((p) => (drawerBranch ? p.branchCode === drawerBranch.code : inside.has(p.branchCode))) : null;
  const shownPeople = filterPeople(listed ?? [], peopleFilter);
  const closedReason = date ? companyClosedReason(closures, date) : null;
  const openList = (f: PeopleFilter) => {
    setPeopleFilter(f);
    setDrawer('company');
  };
  const openBranch = (b: BranchDay) => {
    setPeopleFilter('all');
    setDrawer(b);
  };
  const behind = loaded !== null && (loaded !== date || loadedBrand !== brand);
  const oldTrend = trendOf !== '' && trendOf !== `${range}|${brand}`;
  const openMonth = meta && date ? monthToOpen(date, meta.lastDate) : ''; // a name opens the days around the day on the page
  const tip = (i: number) => {
    const p = points[i];
    return (
      <>
        <div className="r">
          <b>{p.date ? `${weekday(p.date)} ${dm(p.date)}` : p.label}</b>
        </div>
        <div className="r">
          <span>
            <i className="k" style={{ background: 'var(--col)' }} />
            trễ <b>{vn(p.late)}</b>
          </span>
          <span>
            <i className="k" style={{ background: 'var(--ink)' }} />
            vắng <b>{vn(p.absent)}</b>
          </span>
        </div>
        {p.date && p.date !== date && window.innerWidth >= 768 && <div className="r">bấm để xem ngày này</div>}
      </>
    );
  };

  return (
    <StaffMonthCtx.Provider value={openMonth}>
    <Page ready={loaded !== null} waiting={behind && (err ? true : `Đang lấy số liệu ${loaded !== date ? `ngày ${dm(date!)}` : (brand ?? 'tất cả chi nhánh')}…`)}>
      {err && <Alert type="error" showIcon title={`Không tải được dữ liệu: ${err}`} />}
      <PageHead
        title="Chấm công"
        beside={<button type="button" className="hg-b hg-lk" onClick={() => setView('month')}>Xem bảng công tháng</button>}
        actions={
          <>
            <DatePicker
              aria-label="Ngày xem"
              prefix="Ngày"
              allowClear={false}
              value={date ? dayjs(date) : null}
              format={DAY_FORMATS}
              disabledDate={disabledDate}
              presets={meta ? dayPresets(meta) : undefined}
              onChange={(d) => d && setDate(d.format(D))}
              style={{ height: 44, width: 190 }}
            />
            {loaded === null && !err && <i className="hg-room row" style={{ width: 512 }} />}
            {brands.length > 1 && <BrandFilter value={brand} onChange={setBrand} brands={brands} />}
          </>
        }
      >
        {date && (
          <>
            {weekday(date)} {fmt(date)}
            .{' '}
            {meta && date !== meta.lastDate ? <a onClick={() => setDate(meta.lastDate)}>Về ngày mới nhất ({dm(meta.lastDate)})</a> : <AttendanceNoteLine lastDate={meta?.lastDate} />}
          </>
        )}
      </PageHead>
      <StaffSearch month={openMonth} branches={branches} onBranch={openBranch} />

      {loaded === null || !date ? (
        !err && <FrameBody kind="day" />
      ) : totals.total === 0 && totals.notSent === 0 ? (
        <section className="hg-panel" style={{ padding: 32 }}>
          <Empty description={closedReason ? `Ngày ${fmt(date)}: cả công ty nghỉ (${closedReason}).` : `Ngày ${fmt(date)} không có dữ liệu.`} />
        </section>
      ) : (
        <DayPanel totals={totals} date={loaded} average={average} onList={openList} />
      )}

      {loaded !== null && mine.length > 0 && <BranchDayBoard branches={mine} people={everyone} onOpen={openBranch} onList={openList} />}

      {loaded !== null && trendOf !== '' && (
        <section className={oldTrend && !behind ? 'hg-duo hg-old' : 'hg-duo'} aria-busy={oldTrend} style={{ marginTop: 0 }}>
          <div className="hg-card">
            <div className="hg-head" style={{ alignItems: 'flex-start' }}>
              <div>
                <h2 className="hg-h">Trễ và vắng</h2>
                <p className="hg-lb">{shownGrain === 'day' ? 'Số người mỗi ngày. Bấm vào một ngày để xem cả trang của ngày đó.' : 'Tổng số lượt trễ, lượt vắng của cả tuần.'}</p>
              </div>
              <div className="hg-acts">
                <DatePicker.RangePicker
                  aria-label="Khoảng ngày"
                  allowClear={false}
                  format={DAY_FORMATS}
                  disabledDate={disabledDate}
                  presets={meta ? rangePresets(meta) : undefined}
                  value={range ? [dayjs(range[0]), dayjs(range[1])] : null}
                  onChange={(v) => v?.[0] && v[1] && setRange([v[0].format(D), v[1].format(D)])}
                  style={{ height: 44, maxWidth: 260 }}
                />
                <Seg
                  label="Xem theo"
                  value={shownGrain}
                  onChange={setGrain}
                  options={[
                    { value: 'day', label: 'Theo ngày' },
                    { value: 'week', label: 'Theo tuần', disabled: !weekOk, title: weekOk ? undefined : `Cần số liệu của ít nhất ${MIN_WEEKS} tuần` },
                  ]}
                />
              </div>
            </div>
            {points.length === 0 ? (
              <Empty style={{ padding: 40 }} description="Không có số liệu trong khoảng này" />
            ) : (
              <LateAbsent points={points} grain={shownGrain} selected={shownGrain === 'day' ? points.findIndex((p) => p.date === date) : -1} onPick={shownGrain === 'day' ? (i) => points[i].date && setDate(points[i].date!) : undefined} tip={tip} />
            )}
            <div className="hg-lg">
              <span><i className="hg-key" style={{ background: STATUS_COLOR.late }} />Trễ</span>
              <span><i className="hg-key" style={{ background: STATUS_COLOR.absent }} />Vắng</span>
            </div>
          </div>
          <div className="hg-mv">
            <h2 className="hg-h" style={{ padding: '0 10px' }}>Trễ nhiều nhất</h2>
            <h3>{range ? `${dm(range[0])} đến ${dm(range[1])}` : ''}</h3>
            <ul>
              {top.map((t) => (
                <li key={t.staffId} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <StaffLink id={t.staffId} month={meta && range ? monthToOpen(range[1], meta.lastDate) : ''}>{t.name}</StaffLink>
                    <div className="hg-lb">
                      {t.branchCode} {t.branchName.split(' · ').at(-1)}, tổng {t.lateMin} phút
                    </div>
                  </div>
                  <span className="hg-n">{t.lateDays} lần</span>
                </li>
              ))}
              {top.length === 0 && <li className="hg-lb" style={{ padding: '8px 10px' }}>Không ai đi trễ trong khoảng này.</li>}
            </ul>
          </div>
        </section>
      )}

      {loaded !== null && attention.length > 0 && (
        <section className="hg-card">
          <h2 className="hg-h" style={{ marginBottom: 6 }}>Cần chú ý</h2>
          <AttentionList items={attention} />
        </section>
      )}

      <Drawer
        open={drawer !== null}
        onClose={() => setDrawer(null)}
        size={820} // the widest list (Có mặt, whole company) fits; a phone still gets its full width
        title={drawer ? `${drawerBranch ? `${drawerBranch.code} – ${drawerBranch.name}` : (brand ?? 'Toàn công ty')} · ${date ? fmt(date) : ''}` : ''}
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
            action={<a onClick={() => go('closures')}>Lịch nghỉ ›</a>}
          />
        )}
        {/* Buttons, not a Segmented: seven choices must wrap on a phone. */}
        <Space wrap size={[8, 8]} style={{ marginBottom: 12 }}>
          {PEOPLE_FILTERS.filter((f) => f.key !== 'off' || f.key === peopleFilter || listed?.some(f.test)).map((f) => (
            <Button
              key={f.key}
              size="small"
              type={f.key === peopleFilter ? 'primary' : 'default'}
              aria-pressed={f.key === peopleFilter}
              onClick={() => setPeopleFilter(f.key)}
            >
              {f.label}
              {listed ? ` (${filterPeople(listed, f.key).length})` : ''}
            </Button>
          ))}
        </Space>
        <Table
          size="small"
          rowKey="staffId"
          loading={listed === null}
          dataSource={shownPeople}
          pagination={false}
          locale={{ emptyText: listed === null ? ' ' : 'Không có ai' }}
          {...phoneRows<Person>([
            { phone: 'none', title: 'Mã', dataIndex: 'code', width: 80 },
            { phone: 'left', title: 'Tên', key: 'name', render: (_: unknown, p: Person) => <StaffLink id={p.staffId}>{p.name}</StaffLink> },
            ...(drawer === 'company'
              ? [
                  {
                    phone: 'left' as const,
                    title: 'Chi nhánh',
                    dataIndex: 'branchCode',
                    render: (v: string) => (
                      <div title={branchName.get(v)}>
                        {v}
                        <div className="hide-on-phone" style={{ fontSize: 12, maxWidth: 170, color: 'var(--ink2)' }}>
                          {branchName.get(v)}
                        </div>
                      </div>
                    ),
                  },
                ]
              : []),
            // Every row of a one-status list says the same thing: leave the column out, so the minutes fit on a phone.
            ...(peopleFilter === 'late' || peopleFilter === 'absent' || peopleFilter === 'off' || peopleFilter === 'on_time'
              ? []
              : [{ phone: 'right' as const, title: 'Trạng thái', dataIndex: 'status', render: (s: StatusKey) => <StatusDot status={s} /> }]),
            // Minutes come before the times so they show on a phone; a column with nothing in it is left out.
            ...minuteColumns.filter((c) => shownPeople.some((p) => p[c.dataIndex] > 0)),
            { phone: ['left', 'Vào'], title: 'Vào', dataIndex: 'firstIn', render: (v: string | null) => v ?? '—' },
            {
              phone: ['right', 'Ra'],
              title: 'Ra',
              key: 'out',
              render: (_: unknown, p: Person) => (p.missingOut ? <Tag color="warning" style={{ whiteSpace: 'normal' }}>Không chấm</Tag> : (p.lastOut ?? '—')),
            },
          ])}
        />
      </Drawer>
    </Page>
    </StaffMonthCtx.Provider>
  );
}

const minutes = (v: number) => (v ? `${v} phút` : '');
const minuteColumns = [
  { phone: ['right', 'Trễ'] as ['right', string], title: 'Trễ', dataIndex: 'lateMin' as const, align: 'right' as const, render: minutes },
  { phone: ['right', 'Về sớm'] as ['right', string], title: 'Về sớm', dataIndex: 'earlyMin' as const, align: 'right' as const, render: minutes },
];

function StatusDot({ status }: { status: StatusKey }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span style={{ width: 8, height: 8, borderRadius: 4, background: STATUS_COLOR[status] }} />
      {STATUS_LABEL[status]}
    </span>
  );
}
