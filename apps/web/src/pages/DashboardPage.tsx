// Chấm công: who came to work on one day, whom to call, and whether late and absent go up or down.
// This file loads and lays out; the blocks are in dashboard/. Plan: plans/2026-12-27-attendance-redesign.md
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, DatePicker, Empty } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { api } from '../api';
import { go } from '../App';
import { companyClosedReason } from '../closures/closures';
import { useClosures } from '../closures/useClosures';
import { D, type BranchDay, type Meta } from '../dashboard/attendanceDay';
import { chartRange } from '../dashboard/dailyCounts';
import { DailyChart, type Span } from '../dashboard/DailyChart';
import { dayPresets } from '../dashboard/datePresets';
import { dayInRange, readAttendanceLink, type PeopleFilter } from '../dashboard/dayLists';
import { dayNotes } from '../dashboard/dayNotes';
import { DayPanel, dayTotals } from '../dashboard/DayPanel';
import { MonthReport } from '../dashboard/MonthReport';
import { NoteLines } from '../dashboard/NoteLines';
import { OftenLate } from '../dashboard/OftenLate';
import { PeopleOfDay } from '../dashboard/PeopleOfDay';
import { PeopleWindow, type Listed } from '../dashboard/PeopleWindow';
import { Until } from '../dashboard/Until';
import { useDay, useDayRows } from '../dashboard/useDay';
import { usePageLinks } from '../dashboard/usePageLinks';
import { usualDay } from '../dashboard/usual';
import { BrandFilter, Page, PageHead } from '../look/Look';
import { still } from '../look/motion';
import { AttendanceFrame, FrameBody } from '../look/Waiting';
import { brandOf } from '../sales/sales';
import { dm } from '../sales/view';
import { monthToOpen } from '../search/day';
import { StaffMonthCtx } from '../search/staffLink';
import { StaffSearch } from '../search/StaffSearch';
import { DAY_FORMATS } from '../text';
import { useTodoCount } from '../todo';
import '../dashboard/attendance.css';

const NO_BRANCHES: BranchDay[] = [];

export function DashboardPage() {
  const [meta, setMeta] = useState<Meta | undefined>(undefined);
  const [metaErr, setMetaErr] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [view, setView] = useState<'day' | 'month'>('day');
  const [month, setMonth] = useState<string | undefined>(); // asked for by a link
  const [brand, setBrand] = useState<string | null>(null);
  const [span, setSpan] = useState<Span>('14');
  const [listed, setListed] = useState<Listed | null>(null); // the window with people; null = shut
  const closures = useClosures(); // Lịch nghỉ chi nhánh, to name a day the whole company was closed
  const answers = useTodoCount();
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<Meta>('/dashboard/meta')
      .then((m) => {
        setMeta(m);
        if (m) setDate((d) => d ?? dayInRange(readAttendanceLink(window.location.hash).date, m));
      })
      .catch((e: Error) => setMetaErr(e.message));
  }, []);

  const { got: day, err: dayErr } = useDay(date, brand);
  const [from, to] = meta && date ? chartRange(date, meta, Number(span)) : [null, null];
  const { got: rows, err: rowsErr } = useDayRows(from, to, brand);
  const branches = day?.branches ?? NO_BRANCHES;

  usePageLinks(!!meta, branches, (link, branch) => {
    if (link.month) setMonth(link.month);
    setView(link.month ? 'month' : 'day');
    if (link.date) setDate(dayInRange(link.date, meta!));
    if (branch || link.list) setListed({ branch: branch ?? null, filter: link.list ?? 'all' });
  });

  const mine = useMemo(() => (brand === null ? branches : branches.filter((b) => brandOf(b.name) === brand)), [branches, brand]);
  const err = metaErr ?? dayErr ?? rowsErr;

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
  const totals = dayTotals(mine);
  const behind = day !== null && (day.date !== date || day.brand !== brand);
  const oldRows = rows !== null && (rows.from !== from || rows.to !== to || rows.brand !== brand);
  const openMonth = meta && date ? monthToOpen(date, meta.lastDate) : ''; // a name opens the days around the day on the page
  const closedReason = day ? companyClosedReason(closures, day.date) : null;
  const disabledDate = (d: Dayjs) => !meta || d.isBefore(meta.firstDate, 'day') || d.isAfter(meta.lastDate, 'day');
  const openList = (filter: PeopleFilter) => setListed({ branch: null, filter });
  const openBranch = (branch: BranchDay) => setListed({ branch, filter: 'all' });
  const more = meta && dayjs(meta.lastDate).diff(meta.firstDate, 'day') >= 14; // 30 days would show something new
  // The answer of a press on the chart stands on top: bring it into view when it is not.
  const openDay = (d: string) => {
    setDate(d);
    top.current?.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' });
  };

  return (
    <StaffMonthCtx.Provider value={openMonth}>
      <Page ready={day !== null} waiting={behind && (err ? true : `Đang lấy số liệu ${day.date !== date ? `ngày ${dm(date!)}` : (brand ?? 'tất cả chi nhánh')}…`)}>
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
              {day === null && !err && <i className="hg-room row" style={{ width: 512 }} />}
              {brands.length > 1 && <BrandFilter value={brand} onChange={setBrand} brands={brands} />}
            </>
          }
        >
          {date && meta && <Until date={date} lastDate={meta.lastDate} closures={closures} onNewest={() => setDate(meta.lastDate)} />}
        </PageHead>
        <div className="cc-bar" ref={top}>
          <StaffSearch month={openMonth} branches={branches} onBranch={openBranch} />
          {/* Questions belong to no brand yet, so they are only said for the whole company. */}
          {day && <NoteLines notes={dayNotes(mine, day.date, brand === null ? answers : 0)} />}
        </div>

        {day === null || !date ? (
          !err && <FrameBody kind="day" />
        ) : totals.total === 0 ? (
          <section className="hg-panel" style={{ padding: 32 }}>
            <Empty description={closedReason ? `Ngày ${dm(day.date)}: cả công ty nghỉ (${closedReason}).` : `Ngày ${dm(day.date)} chưa có chấm công.`} />
          </section>
        ) : (
          <>
            <DayPanel totals={totals} date={day.date} usual={totals.notSent > 0 ? null : usualDay(day.days14, day.date)} onList={openList} />
            <PeopleOfDay branches={mine} people={day.people} often={day.late7} onOpen={openBranch} onList={openList} />
          </>
        )}

        {day !== null && (
          <div className="cc-under">
            {rows && <DailyChart got={rows} date={day.date} span={span} onSpan={more ? setSpan : null} waits={oldRows && !behind} onDay={openDay} />}
            <OftenLate key={`${day.date}${day.brand}`} people={day.late7} date={day.date} />
          </div>
        )}
        <PeopleWindow
          of={listed}
          date={date ?? ''}
          branches={mine}
          everybody={brand ?? 'Tất cả chi nhánh'}
          people={day && day.date === date ? day.people : null}
          onFilter={(filter) => setListed((l) => l && { ...l, filter })}
          onClose={() => setListed(null)}
        />
      </Page>
    </StaffMonthCtx.Provider>
  );
}
