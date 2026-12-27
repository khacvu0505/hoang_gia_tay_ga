// Tổng quan (company): what the owner opens in the morning. The answer in one sentence, then the money, what needs a call, and who came to work.
// This file loads and lays out; the blocks are in overview/.
import { useEffect, useMemo, useState } from 'react';
import { Alert, Empty } from 'antd';
import { api } from '../api';
import { go } from '../App';
import { companyClosedReason } from '../closures/closures';
import { useClosures } from '../closures/useClosures';
import { type AttendanceDay, loadAttendanceDay, type Meta } from '../dashboard/attendanceDay';
import type { Person } from '../dashboard/dayLists';
import { PhotoTrouble } from '../ledger/PhotoTrouble';
import { Page, PageHead } from '../look/Look';
import { useMedia } from '../look/screen';
import { OverviewFrame } from '../look/Waiting';
import { AttendanceFresh, BookFresh } from '../overview/DataFreshness';
import { ItemsWindow, type Shown } from '../overview/ItemsWindow';
import { MoneyPanel } from '../overview/MoneyPanel';
import { salesLine } from '../overview/overview-story';
import { PeopleToday } from '../overview/PeopleToday';
import { bookTodo, clockTodo, slowTodo } from '../overview/todos';
import { TodoList } from '../overview/TodoList';
import { useCompare } from '../sales/compare';
import { DaysOfMonth } from '../sales/DaysOfMonth';
import { useDataMonthTargets } from '../sales/kpiTargets';
import { NextStep } from '../sales/NextStep';
import { againstPace, missingDays, vnToday } from '../sales/pace';
import { branchMonth } from '../sales/sales';
import { useSales } from '../sales/useSales';
import { dm, monthView, weekday } from '../sales/view';
import { greeting } from '../text';
import '../overview/overview.css';

/** The newest day of attendance with its people. `people` null = only the names could not be loaded. */
function useAttendance() {
  const [meta, setMeta] = useState<Meta | undefined>(undefined);
  const [got, setGot] = useState<{ day: AttendanceDay; people: Person[] | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stale = false;
    api<Meta>('/dashboard/meta')
      .then(async (m) => {
        if (stale) return;
        setMeta(m);
        if (!m) return;
        const [day, people] = await Promise.all([loadAttendanceDay(m.lastDate), api<Person[]>(`/dashboard/people?date=${m.lastDate}`).catch(() => null)]);
        if (!stale) setGot({ day, people });
      })
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, []);
  return { meta, got, err, ready: got !== null || meta === null || err !== null };
}

export function OverviewPage() {
  const sales = useSales();
  const { meta, got, err, ready } = useAttendance();
  const closures = useClosures();
  const phone = useMedia('(max-width: 767px)');
  const [shown, setShown] = useState<Shown | null>(null);
  const compare = useCompare(sales.lastDate);
  const targets = useDataMonthTargets(sales.branches, sales.lastDate);
  const month = useMemo(() => (sales.branches && sales.lastDate ? branchMonth(sales.branches, sales.days, sales.lastDate, targets) : null), [sales.branches, sales.days, sales.lastDate, targets]);
  const view = useMemo(() => (month && sales.lastDate ? monthView(month, [...sales.earlier, ...sales.days], sales.lastDate) : null), [month, sales.earlier, sales.days, sales.lastDate]);

  if (!ready || (sales.branches === null && sales.err === null)) return <OverviewFrame />;

  const today = vnToday();
  const gapsAfter = (date: string) => {
    const all = missingDays(date, today, () => false);
    const missing = all.filter((d) => !companyClosedReason(closures, d));
    const shut = all.filter((d) => companyClosedReason(closures, d));
    return { missing, closed: shut.length ? `${shut.map(dm).join(', ')} (${[...new Set(shut.map((d) => companyClosedReason(closures, d)))].join(', ')})` : null };
  };

  const money = view && month && sales.lastDate ? { view, month, date: sales.lastDate, pace: againstPace(view, sales.lastDate), gaps: gapsAfter(sales.lastDate) } : null;
  const work = got && meta ? { ...got, date: meta.lastDate, gaps: gapsAfter(meta.lastDate) } : null;
  // What is missing comes first: without its sổ thu a branch only looks slow.
  const todos = [
    ...(money ? bookTodo(money.gaps.missing, money.date, money.view.noBook) : []),
    ...(work ? clockTodo(work.gaps.missing, work.date, work.day.branches) : []),
    ...(money ? slowTodo(money.month, money.date) : []),
  ];
  const line = money && salesLine(money.pace, money.date, money.view.left);
  const count = todos.length ? `Có ${todos.length} việc cần chú ý.` : money && work ? 'Không có việc gì cần chú ý.' : '';
  const nothing = money && work ? 'Không có việc gì cần chú ý.' : err || sales.err ? 'Chưa biết hết, vì có phần không tải được.' : 'Có số liệu rồi, chỗ này sẽ báo ngày nào, chi nhánh nào thiếu số liệu hoặc chậm KPI.';
  // The days whose sổ thu could be there by now, inside the month of the picture.
  const waiting = money ? money.gaps.missing.filter((d) => d.slice(0, 7) === money.date.slice(0, 7)).length : 0;
  const days = money && (
    <>
      <DaysOfMonth view={money.view} date={money.date} waiting={waiting} phone={phone} />
      <button type="button" className="hg-b hg-lk ov-more" onClick={() => go('sales')}>
        Xem kinh doanh
      </button>
    </>
  );

  return (
    <Page>
      <PageHead
        title={greeting()}
        actions={
          (money || work) && (
            <div className="ov-freshes">
              {money && <BookFresh view={money.view} date={money.date} {...money.gaps} waiting={sales.waiting.lines} sample={sales.sample} />}
              {work && <AttendanceFresh day={work.day} date={work.date} {...work.gaps} />}
            </div>
          )
        }
      >
        <span className="ov-say">
          {weekday(today)} {dm(today)}. <b>{[line, count].filter(Boolean).join(' ')}</b>
        </span>
      </PageHead>
      <PhotoTrouble onOpen={() => go('ledger', 'upload=1')} />
      {err && <Alert type="error" showIcon title={`Không tải được chấm công: ${err}`} />}

      <div className="ov-two">
        {money ? (
          <MoneyPanel view={money.view} pace={money.pace} compare={compare} codes={money.month.map((m) => m.code)} date={money.date}>
            {!phone && days}
          </MoneyPanel>
        ) : (
          <section className="hg-panel" style={{ paddingBottom: 20 }}>
            <Empty description={sales.err ? `Không tải được doanh thu: ${sales.err}` : 'Chưa có dòng sổ thu nào được duyệt.'}>{!sales.err && <NextStep waiting={sales.waiting.lines} />}</Empty>
          </section>
        )}
        <TodoList todos={todos} empty={nothing} onShow={setShown} />
      </div>
      {phone && days && (
        <section className="hg-panel">
          <h2 className="hg-h">Doanh thu từng ngày</h2>
          {days}
        </section>
      )}
      {work ? (
        <PeopleToday day={work.day} people={work.people} date={work.date} phone={phone} onShow={setShown} />
      ) : (
        !err && (
          <section className="hg-panel" style={{ paddingBottom: 20 }}>
            <Empty description="Chưa có số liệu chấm công.">
              <a onClick={() => go('upload')}>Nhập chấm công</a>
            </Empty>
          </section>
        )
      )}
      <ItemsWindow shown={shown} onClose={() => setShown(null)} />
    </Page>
  );
}
