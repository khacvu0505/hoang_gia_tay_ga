// Kinh doanh, from the approved sổ thu lines: how much this month, in time for the KPI or not, which branch to call.
// It shows the newest day that is over, not "today so far": the photos come at the end of the day.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, DatePicker, Empty } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { go } from '../App';
import { dayPresets } from '../dashboard/datePresets';
import { BrandFilter, Loading, Page, PageHead } from '../look/Look';
import { still } from '../look/motion';
import { branchQuery, readBranchLink } from '../sales/branch';
import { BranchTable } from '../sales/BranchTable';
import { useCompare } from '../sales/compare';
import { CompareBlock } from '../sales/CompareBlock';
import { DayCards } from '../sales/DayCards';
import { useDataMonthTargets } from '../sales/kpiTargets';
import { MonthPanel } from '../sales/MonthPanel';
import { branchMonth, money } from '../sales/sales';
import { useSales } from '../sales/useSales';
import { monthView, weekdayIn } from '../sales/view';
import { BranchSalesPage } from './BranchSalesPage';

/** All branches, or one of them (`#/sales?branch=CN10&month=2026-11`). What was loaded, chosen and scrolled to is still there on the way back. */
export function SalesPage() {
  const sales = useSales();
  const [picked, setPicked] = useState<string | null>(null);
  const [brand, setBrand] = useState<string | null>(null);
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
  if (link && sales.branches) return <BranchSalesPage key={link.code} code={link.code} month={link.month} branches={sales.branches} brands={sales.brands} />;
  return <AllBranches sales={sales} compare={compare} picked={picked} setPicked={setPicked} brand={brand} setBrand={setBrand} onOpen={open} scrollTo={scrolled.current} />;
}

type AllProps = {
  sales: ReturnType<typeof useSales>;
  compare: ReturnType<typeof useCompare>;
  picked: string | null;
  setPicked: (d: string) => void;
  brand: string | null;
  setBrand: (b: string | null) => void;
  onOpen: (code: string) => void;
  scrollTo: number;
};
function AllBranches({ sales, compare, picked, setPicked, brand, setBrand, onOpen, scrollTo }: AllProps) {
  const { branches, lastDate, days, earlier, brands, waiting, sample, err } = sales;
  const [lit, setLit] = useState<string | null>(null);
  const table = useRef<HTMLHeadingElement>(null);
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
  if (!branches) return <Loading />;
  if (!lastDate || !date || !view) {
    return (
      <Page>
        <PageHead title="Kinh doanh" />
        <section className="hg-panel" style={{ padding: 32 }}>
          <Empty description={waiting.lines ? `Chưa có dòng sổ thu nào được duyệt. ${waiting.lines} dòng đang chờ.` : 'Chưa có sổ thu nào.'}>
            <a onClick={() => go(waiting.lines ? 'ledger' : 'sources')}>{waiting.lines ? 'Duyệt sổ thu' : 'Kết nối thư mục ảnh'}</a>
          </Empty>
        </section>
      </Page>
    );
  }

  const first = dayjs(lastDate).startOf('month').format('YYYY-MM-DD');
  const toTable = () => {
    table.current?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
    table.current?.focus({ preventScroll: true });
  };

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
              format="DD/MM/YYYY"
              value={dayjs(date)}
              presets={dayPresets({ firstDate: first, lastDate })}
              disabledDate={(d: Dayjs) => d.isBefore(first, 'day') || d.isAfter(lastDate, 'day')}
              onChange={(d) => d && setPicked(d.format('YYYY-MM-DD'))}
              style={{ height: 44 }}
            />
          </>
        }
      >
        Đến hết {weekdayIn(date)} {dayjs(date).format('DD/MM/YYYY')}, tính từ sổ thu đã duyệt.{sample && <b> Có số liệu mẫu.</b>}
      </PageHead>
      {waiting.lines > 0 && (
        <Alert
          type="warning"
          title={
            <>
              <b>{waiting.lines} dòng sổ thu chờ duyệt</b>, {money(waiting.money)} chưa tính vào doanh thu.
            </>
          }
          action={<Button onClick={() => go('ledger')}>Duyệt sổ thu</Button>}
        />
      )}
      <MonthPanel view={view} compare={compare} codes={shops.map((s) => s.code)} date={date} brand={brand} onSlow={toTable} />
      <DayCards view={view} shops={shops} date={date} onSlow={toTable} />
      <CompareBlock data={compare} shops={shops} onOpen={onOpen} onPoint={setLit} />
      <BranchTable shops={shops} known={view.known} date={date} brand={brand} brands={brands} lit={lit} onOpen={onOpen} head={table} />
    </Page>
  );
}
