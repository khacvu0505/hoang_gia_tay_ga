// Kinh doanh, from the approved sổ thu lines: how much this month, in time for the KPI or not, which branch to call.
// This file loads and lays out; the blocks are in sales/.
// It shows the newest day that is over, not "today so far": the photos come at the end of the day.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, DatePicker, Empty } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { go } from '../App';
import { companyClosedReason } from '../closures/closures';
import { useClosures } from '../closures/useClosures';
import { dayPresets } from '../dashboard/datePresets';
import { BrandFilter, Page, PageHead } from '../look/Look';
import { BranchFrame, SalesFrame } from '../look/Waiting';
import { useMedia } from '../look/screen';
import { branchQuery, readBranchLink } from '../sales/branch';
import { BeforeList } from '../sales/BeforeList';
import { pastOf } from '../sales/before';
import { useCompare } from '../sales/compare';
import { DaysOfMonth } from '../sales/DaysOfMonth';
import { useDataMonthTargets } from '../sales/kpiTargets';
import { MonthPanel } from '../sales/MonthPanel';
import { NextStep } from '../sales/NextStep';
import { missingDays, vnToday } from '../sales/pace';
import { branchMonth, vndExact } from '../sales/sales';
import { SlowBranches } from '../sales/SlowBranches';
import { useSales } from '../sales/useSales';
import { monthView, weekdayIn } from '../sales/view';
import { BranchSalesPage } from './BranchSalesPage';
import { DAY_FORMATS } from '../text';
import '../sales/sales.css';

/** All branches, or one of them (`#/sales?branch=CN10&month=2026-11`, or `&from=…&to=…`). What was loaded, chosen and scrolled to is still there on the way back. */
export function SalesPage() {
  const sales = useSales();
  const [picked, setPicked] = useState<string | null>(null);
  const [brand, setBrand] = useState<string | null>(null);
  const [inTime, setInTime] = useState<boolean | null>(null); // the branches in time: open or folded
  const [link, setLink] = useState(() => readBranchLink(window.location.hash));
  const scrolled = useRef(0);
  const compare = useCompare(picked ?? sales.lastDate);
  useEffect(() => {
    // Trợ lý AI can also ask for a branch while this page is open. Links to other pages are not touched.
    const read = () => /^#\/?sales(\?|$)/.test(window.location.hash) && setLink(readBranchLink(window.location.hash));
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const open = (code: string) => {
    scrolled.current = window.scrollY;
    go('sales', branchQuery(code));
  };
  if (link && !sales.branches && !sales.err) return <BranchFrame />;
  if (link && sales.branches) return <BranchSalesPage key={link.code} code={link.code} span={link.span} branches={sales.branches} brands={sales.brands} />;
  return <AllBranches sales={sales} compare={compare} picked={picked} setPicked={setPicked} brand={brand} setBrand={setBrand} inTime={inTime} setInTime={setInTime} onOpen={open} scrollTo={scrolled.current} />;
}

type AllProps = {
  sales: ReturnType<typeof useSales>;
  compare: ReturnType<typeof useCompare>;
  picked: string | null;
  setPicked: (d: string) => void;
  brand: string | null;
  setBrand: (b: string | null) => void;
  inTime: boolean | null;
  setInTime: (open: boolean) => void;
  onOpen: (code: string) => void;
  scrollTo: number;
};
function AllBranches({ sales, compare, picked, setPicked, brand, setBrand, inTime, setInTime, onOpen, scrollTo }: AllProps) {
  const { branches, lastDate, days, earlier, brands, waiting, err } = sales;
  const closures = useClosures();
  const phone = useMedia('(max-width: 767px)');
  const targets = useDataMonthTargets(branches, lastDate);
  const date = picked ?? lastDate;
  // Back from a branch: to the row that was clicked. Once, when the page comes back.
  useLayoutEffect(() => {
    if (scrollTo) window.scrollTo({ top: scrollTo, behavior: 'instant' });
  }, []);

  const month = useMemo(() => (branches && date ? branchMonth(branches, days, date, targets) : []), [branches, days, date, targets]);
  const rows = useMemo(() => [...earlier, ...days], [earlier, days]);
  const shops = useMemo(() => month.filter((m) => brand === null || m.brand === brand), [month, brand]);
  const view = useMemo(() => (date ? monthView(shops, rows, date) : null), [shops, rows, date]);

  if (err) return <Alert type="error" showIcon title={`Không tải được: ${err}`} />;
  if (!branches) return <SalesFrame />;
  if (!lastDate || !date || !view) {
    return (
      <Page>
        <PageHead title="Kinh doanh" />
        <section className="hg-panel" style={{ padding: 32 }}>
          <Empty description={waiting.lines ? `Chưa có dòng sổ thu nào được duyệt. ${waiting.lines} dòng đang chờ.` : 'Chưa có sổ thu nào.'}>
            <NextStep waiting={waiting.lines} />
          </Empty>
        </section>
      </Page>
    );
  }

  const first = dayjs(lastDate).startOf('month').format('YYYY-MM-DD');
  // Days that are over but whose sổ thu is not in. When an earlier day was picked, the days after it are not missing, only not looked at.
  const over = date === lastDate ? missingDays(date, vnToday(), (d) => companyClosedReason(closures, d) !== null).filter((d) => d.slice(0, 7) === date.slice(0, 7)).length : 0;
  const codes = shops.map((s) => s.code);

  return (
    <Page>
      <PageHead
        title="Kinh doanh"
        actions={
          <>
            <BrandFilter value={brand} onChange={setBrand} brands={brands} />
            <DatePicker
              aria-label="Xem đến hết ngày"
              allowClear={false}
              format={DAY_FORMATS}
              value={dayjs(date)}
              presets={dayPresets({ firstDate: first, lastDate })}
              disabledDate={(d: Dayjs) => d.isBefore(first, 'day') || d.isAfter(lastDate, 'day')}
              onChange={(d) => d && setPicked(d.format('YYYY-MM-DD'))}
              style={{ height: 44 }}
            />
          </>
        }
      >
        Đến hết {weekdayIn(date)} {dayjs(date).format('DD/MM/YYYY')}, tính từ sổ thu đã duyệt.
      </PageHead>
      {waiting.lines > 0 && (
        <p className="sl-wait">
          Còn <b>{waiting.lines} dòng sổ thu chờ duyệt</b> ({vndExact(waiting.money)}), chưa tính vào doanh thu.
          <button type="button" className="hg-b hg-lk" onClick={() => go('ledger')}>
            Duyệt sổ thu
          </button>
        </p>
      )}
      <MonthPanel view={view} compare={compare} codes={codes} date={date} />
      <div className="sl-two">
        <section className="hg-card sl-days">
          <h2 className="hg-h">Doanh thu từng ngày</h2>
          <DaysOfMonth view={view} date={date} waiting={over} phone={phone} />
        </section>
        <BeforeList rows={compare.periods && pastOf(compare.periods, new Set(codes))} err={compare.err} old={compare.loading && compare.periods !== null} />
      </div>
      <SlowBranches shops={shops} date={date} brands={brands} month={compare.periods?.find((p) => p.key === 'month') ?? null} open={inTime} onOpen={setInTime} onBranch={onOpen} />
    </Page>
  );
}
