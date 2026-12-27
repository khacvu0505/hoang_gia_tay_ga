// One branch in Kinh doanh: a month, or the days a person chose, day by day, month by month, against before, and its hóa đơn.
// This file loads and lays out; the blocks are in sales/branch-page/.
import { useEffect, useRef, useState } from 'react';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, Button, Empty } from 'antd';
import { go } from '../App';
import { BrandDot, Page, PageHead, Seg } from '../look/Look';
import { still } from '../look/motion';
import { BranchFrame } from '../look/Waiting';
import { branchQuery, loadMonths, loadSpan, type Span, spanName, useLoad } from '../sales/branch';
import { BranchBills } from '../sales/BranchBills';
import { BranchHead } from '../sales/branch-page/BranchHead';
import { BranchPast } from '../sales/branch-page/BranchPast';
import { MonthDays } from '../sales/branch-page/MonthDays';
import { MonthsTab } from '../sales/branch-page/MonthsTab';
import { MonthTop } from '../sales/branch-page/MonthTop';
import { RangeDays } from '../sales/branch-page/RangeDays';
import { RangeTop } from '../sales/branch-page/RangeTop';
import type { Months, Shown, ShownMonth } from '../sales/branch-page/types';
import type { SalesBranch } from '../sales/sales';
import '../sales/sales.css';

export function BranchSalesPage({ code, span, branches, brands }: { code: string; span: Span | null; branches: SalesBranch[]; brands: string[] }) {
  const branch = branches.find((b) => b.code === code);
  const { data, err, loading } = useLoad(`${code}|${span ?? ''}`, () => loadSpan(code, span));
  const months = useLoad(code, () => loadMonths(code));
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' }); // braces: newer Chrome returns a promise here
  }, []);

  const back = (
    <Button type="link" icon={<ArrowLeftOutlined />} style={{ paddingInline: 0 }} onClick={() => go('sales')}>
      Kinh doanh
    </Button>
  );
  if (!branch || err) {
    return (
      <Page>
        <PageHead above={back} title={branch?.name.split(' · ').at(-1) ?? 'Chi nhánh'} />
        <Alert type="error" showIcon title={branch ? `Không tải được: ${err}` : `Không có chi nhánh ${code}.`} action={branch && span ? <Button onClick={() => go('sales', branchQuery(code))}>Xem tháng mới nhất</Button> : undefined} />
      </Page>
    );
  }
  if (!data) return <BranchFrame above={back} title={branch.name.split(' · ').at(-1)} />;
  const open = (c: string, s: Span | null) => go('sales', branchQuery(c, s));

  return (
    <Page waiting={loading && `Đang lấy số liệu ${span ? spanName(span) : 'tháng mới nhất'}…`}>
      <PageHead above={back} title={branch.name.split(' · ').at(-1)} actions={<BranchHead branch={branch} branches={branches} data={data} months={months.data} span={span} onOpen={open} />}>
        <BrandDot brand={branch.brand} brands={brands} />
        {branch.brand}, {code}. Tính từ sổ thu đã duyệt.
      </PageHead>
      {data.to ? (
        <Body key={`${code}${data.month ?? `${data.from}${data.to}`}`} branch={branch} data={data as Shown} months={months} onMonth={(m) => open(code, m)} />
      ) : (
        <section className="hg-panel" style={{ padding: 32 }}>
          <Empty description="Chưa có sổ thu nào được duyệt." />
        </section>
      )}
    </Page>
  );
}

function Body({ branch, data, months, onMonth }: { branch: SalesBranch; data: Shown; months: Months; onMonth: (m: string) => void }) {
  const [tab, setTab] = useState<'days' | 'months'>('days');
  const [day, setDay] = useState(data.to); // the newest day until another one is pressed
  const [whole, setWhole] = useState(true);
  const bills = useRef<HTMLHeadingElement>(null);
  const month = data.month === null ? null : (data as ShownMonth);
  const toBills = (d: string) => {
    setDay(d);
    setWhole(false);
    bills.current?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
    bills.current?.focus({ preventScroll: true });
  };
  const days = month ? <MonthDays branch={branch} data={month} day={day} onDay={setDay} onBills={toBills} /> : <RangeDays branch={branch} data={data} onDay={toBills} />;
  return (
    <>
      {month ? <MonthTop branch={branch} data={month} /> : <RangeTop data={data} />}
      <div className="sl-two">
        <section className="hg-card">
          <div className="sl-head">
            <h2 className="hg-h">Doanh thu</h2>
            <Seg
              label="Xem theo"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'days', label: 'Theo ngày' },
                { value: 'months', label: 'Theo tháng' },
              ]}
            />
          </div>
          {tab === 'days' ? days : <MonthsTab months={months} month={data.month} onMonth={onMonth} />}
        </section>
        {month && <BranchPast branch={branch} data={month} />}
      </div>
      <BranchBills code={branch.code} span={data.month ?? [data.from, data.to]} picked={day} whole={whole} onWhole={setWhole} head={bills} />
    </>
  );
}
