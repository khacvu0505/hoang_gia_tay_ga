// One branch in Kinh doanh: a month against the one before and against last year, day by day, month by month, and its hóa đơn.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftOutlined, DownloadOutlined } from '@ant-design/icons';
import { Alert, App, Button, DatePicker, Empty, Select, Table } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { go } from '../App';
import { mayOpen, useMe } from '../auth/auth';
import { MonthWave } from '../charts/MonthWave';
import { PairBars } from '../charts/PairBars';
import { BrandDot, Change, Loading, Page, PageHead, Seg, TickBar } from '../look/Look';
import { still } from '../look/motion';
import { type BranchMonthData, branchQuery, type DayLine, dayLines, loadAllBills, loadMonth, loadMonths, monthLines, type MonthLine, monthName, type MonthsData, useLoad, visitsOf } from '../sales/branch';
import { BranchBills } from '../sales/BranchBills';
import { GROUPS } from '../sales/BranchTable';
import { compareLines, gapWords, PERIOD_NAME, range, useCompare } from '../sales/compare';
import { targetFor, useKpiStore } from '../sales/kpiTargets';
import { Money } from '../sales/MonthPanel';
import { branchMonth, type BranchMonth, money, paceOn, pct1, SALES_FIRST_MONTH, type SalesBranch, vndExact } from '../sales/sales';
import { dm, monthView, weekday, WEEKDAY_SHORT } from '../sales/view';

export function BranchSalesPage({ code, month, branches, brands }: { code: string; month: string | null; branches: SalesBranch[]; brands: string[] }) {
  const branch = branches.find((b) => b.code === code);
  const { data, err } = useLoad(`${code}|${month ?? ''}`, () => loadMonth(code, month));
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
        <Alert type="error" showIcon title={branch ? `Không tải được: ${err}` : `Không có chi nhánh ${code}.`} action={branch && month ? <Button onClick={() => go('sales', branchQuery(code))}>Xem tháng mới nhất</Button> : undefined} />
      </Page>
    );
  }
  if (!data) return <Loading />;
  const open = (c: string, m: string | null) => go('sales', branchQuery(c, m));
  const all = months.data?.all ?? [];
  const newest = data.lastDate?.slice(0, 7);

  return (
    <Page>
      <PageHead
        above={back}
        title={branch.name.split(' · ').at(-1)}
        actions={
          <>
            <Select
              showSearch={{ optionFilterProp: 'label' }}
              aria-label="Đổi chi nhánh"
              value={code}
              onChange={(c) => open(c, month)}
              options={branches.map((b) => ({ value: b.code, label: `${b.code} ${b.name.split(' · ').at(-1)}` }))}
              style={{ width: 230, height: 44 }}
            />
            {data.month && (
              <DatePicker
                picker="month"
                aria-label="Chọn tháng"
                allowClear={false}
                format="[Tháng] MM/YYYY"
                value={dayjs(`${data.month}-01`)}
                disabledDate={(d: Dayjs) => d.format('YYYY-MM') > newest! || (all.length > 0 && d.format('YYYY-MM') < all[0])}
                onChange={(d) => d && open(code, d.format('YYYY-MM'))}
                style={{ height: 44 }}
              />
            )}
            {data.month && data.month !== newest && (
              <Button onClick={() => open(code, null)} style={{ height: 44 }}>
                Về tháng {monthName(newest!)}
              </Button>
            )}
            {data.month && <ExcelButton branch={branch} data={data} months={months.data} />}
          </>
        }
      >
        <BrandDot brand={branch.brand} brands={brands} />
        {branch.brand}, {code}. Tính từ sổ thu đã duyệt.{data.days.some((d) => d.sample) && <b> Có số liệu mẫu.</b>}
      </PageHead>
      {data.month && data.to ? (
        <Body key={`${code}${data.month}`} branch={branch} data={data as Shown} months={months} onMonth={(m) => open(code, m)} />
      ) : (
        <section className="hg-panel" style={{ padding: 32 }}>
          <Empty description="Chưa có sổ thu nào được duyệt." />
        </section>
      )}
    </Page>
  );
}

type Shown = BranchMonthData & { month: string; to: string; lastDate: string };
type Months = { data: MonthsData | null; err: string | null };

function Body({ branch, data, months, onMonth }: { branch: SalesBranch; data: Shown; months: Months; onMonth: (m: string) => void }) {
  const [tab, setTab] = useState<'days' | 'months'>('days');
  const [day, setDay] = useState(data.to); // the newest day until another one is clicked
  const [whole, setWhole] = useState(true);
  const bills = useRef<HTMLHeadingElement>(null);
  const toBills = (d: string) => {
    setDay(d);
    setWhole(false);
    bills.current?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
    bills.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <MonthTop branch={branch} data={data} />
      <section className="hg-card">
        <Seg
          label="Xem theo"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'days', label: 'Theo ngày' },
            { value: 'months', label: 'Theo tháng' },
          ]}
        />
        <div style={{ marginTop: 16 }}>{tab === 'days' ? <Days branch={branch} data={data} onDay={toBills} /> : <MonthsTab months={months} month={data.month} onMonth={onMonth} />}</div>
      </section>
      <BranchBills code={branch.code} month={data.month} picked={day} whole={whole} onWhole={setWhole} head={bills} />
    </>
  );
}

function MonthTop({ branch, data }: { branch: SalesBranch; data: Shown }) {
  const me = useMe();
  const { to, month, days } = data;
  const store = useKpiStore();
  const newest = month === data.lastDate.slice(0, 7);
  const withKpi = month >= SALES_FIRST_MONTH;
  const target = targetFor(store, branch.code, month);
  const b = branchMonth([branch], days, to, { [branch.code]: target })[0];
  const v = monthView([b], days, to);
  const visits = visitsOf(days);
  const [before, lastYear] = compareLines(data.compare);
  const others = useCompare(newest ? to : null);
  const periods = others.periods ? compareLines(others.periods, new Set([branch.code])).filter((l) => l.key !== 'month') : [];
  return (
    <section className="hg-panel" style={{ paddingBottom: 20 }}>
      <div className="hg-top">
        <div>
          <p className="hg-lb">
            Doanh thu tháng {monthName(month)}
            {newest && `, đến hết ${dm(to)}`}
          </p>
          <div className="hg-n hg-big" title={vndExact(b.revenueMonth)}>
            <Money v={b.revenueMonth} />
          </div>
          {withKpi && (
            <p className="hg-lb hg-kp">
              <TickBar share={b.reached} />
              {pct1(b.reached)} của KPI {money(b.target)}
              {mayOpen(me.role, 'kpi-targets') && <a onClick={() => go('kpi-targets', branchQuery(branch.code))}>Sửa</a>}
            </p>
          )}
          <Against line={before} name="tháng trước" />
          <Against line={lastYear} name="cùng tháng năm trước" />
        </div>
        <div>
          <p className="hg-say">
            {withKpi && newest && <b>{GROUPS.find((g) => g.status === b.status)!.name}. </b>}
            Trung bình mỗi ngày thu <b>{money(v.average)}</b>
            {visits !== null && (
              <>
                , {newest ? 'đến nay' : 'cả tháng'} có <b>{visits.toLocaleString('vi-VN')}</b> lượt khách
              </>
            )}
            . {withKpi && <Kpi b={b} left={v.left} need={v.need} average={v.average} to={to} />}
            {b.missing.length > 0 && ` Chưa có sổ thu ${b.missing.length} ngày: ${b.missing.map(dm).join(', ')}. Các ngày này đang tính là 0.`}
          </p>
          {newest && <Message branch={b} date={to} />}
        </div>
      </div>
      {periods.length > 0 && (
        <div className="hg-lg" style={{ marginTop: 16 }}>
          {periods.map((l) => (
            <span key={l.key} title={`${l.dates} so với ${l.datesBefore}`}>
              {PERIOD_NAME[l.key].title} {l.change === null ? 'chưa đủ số liệu để so' : <Change share={l.change} />}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function Kpi({ b, left, need, average, to }: { b: BranchMonth; left: number; need: number | null; average: number; to: string }) {
  if (b.remaining === 0) return <b>Đã đạt KPI tháng.</b>;
  if (need === null) {
    return (
      <>
        Hết tháng còn thiếu <b>{money(b.remaining)}</b> so với KPI.
      </>
    );
  }
  return (
    <>
      Đến {dm(to)} cần đạt {pct1(paceOn(to))} KPI. Còn thiếu <b>{money(b.remaining)}</b>, {left} ngày còn lại mỗi ngày cần <b>{money(need)}</b>
      {need > average ? `, nhiều hơn hiện nay ${money(need - average)}.` : '.'}
    </>
  );
}

function Against({ line, name }: { line: ReturnType<typeof compareLines>[number] | undefined; name: string }) {
  if (!line || line.now === null || line.before === null) return <p className="hg-lb hg-mb" style={{ minHeight: 0 }}>Chưa đủ sổ thu để so với {name}.</p>;
  return (
    <div className="hg-lb hg-mb" title="Chỉ tính những ngày có sổ thu ở cả hai tháng.">
      <p>
        <b className="hg-n">
          <Change share={line.change} />
        </b>{' '}
        so với {name}
      </p>
      <p>
        {line.datesBefore} thu <b title={vndExact(line.before)}>{money(line.before)}</b>, {gapWords(line.now, line.before)}
      </p>
      {line.matched < line.days && (
        <p>
          So trên {line.matched}/{line.days} ngày có sổ ở cả hai tháng
        </p>
      )}
    </div>
  );
}

/** The newest rows; the rest opens with one click, so that the hóa đơn below stay near. */
const ROWS = 7;
const Fold = ({ all, open, onOpen, name }: { all: number; open: boolean; onOpen: (open: boolean) => void; name: string }) =>
  all <= ROWS ? null : (
    <Button type="link" aria-expanded={open} style={{ paddingInline: 8, marginTop: 4 }} onClick={() => onOpen(!open)}>
      {open ? 'Thu gọn' : `Xem đủ ${all} ${name}`}
    </Button>
  );

function Days({ branch, data, onDay }: { branch: SalesBranch; data: Shown; onDay: (d: string) => void }) {
  const { to } = data;
  const [open, setOpen] = useState(false);
  const month = dayjs(to).month() + 1;
  const lines = dayLines(data, to);
  const byDay = [...lines].reverse();
  const phone = window.innerWidth < 768;
  const tip = (i: number): ReactNode => {
    const l = byDay[i];
    if (!l) return <div className="r">{`${i + 1}/${month} chưa tới`}</div>;
    return (
      <>
        <div className="r">
          <b>
            {weekday(l.date)} {dm(l.date)}
          </b>
        </div>
        <div className="r">
          <b>{l.state === 'no-book' ? 'chưa có sổ thu' : l.state === 'waits' ? 'chờ duyệt' : money(l.revenue!)}</b>
          {l.before !== null && <span>tháng trước {money(l.before)}</span>}
        </div>
      </>
    );
  };
  return (
    <div className="hg-split">
      {lines.some((l) => l.revenue !== null) && (
        <MonthWave
          values={byDay.map((l) => l.revenue)}
          days={dayjs(to).daysInMonth()}
          month={month}
          need={null}
          size={phone ? { height: 190, top: 64 } : { height: 300, top: 40 }}
          tip={tip}
          label={`Doanh thu từng ngày của ${branch.name} trong tháng ${month}. Dùng phím mũi tên để xem từng ngày.`}
        />
      )}
      <div>
        <p className="hg-lb" style={{ margin: '0 0 8px' }}>
          Bấm vào ngày để xem hóa đơn của ngày đó.
        </p>
        <Table<DayLine>
          size="small"
          rowKey="date"
          dataSource={open ? lines : lines.slice(0, ROWS)}
          pagination={false}
          onRow={(l) => ({ onClick: () => onDay(l.date), style: { cursor: 'pointer' } })}
          columns={[
            {
              title: 'Ngày',
              key: 'date',
              render: (_, l) => (
                <button type="button" className="hg-b hg-name" style={{ whiteSpace: 'nowrap' }}>
                  {WEEKDAY_SHORT[dayjs(l.date).day()]} {dm(l.date)}
                </button>
              ),
            },
            { title: 'Doanh thu', key: 'now', align: 'right', render: (_, l) => (l.revenue === null ? <span className="hg-lb">{l.state === 'waits' ? 'Chờ duyệt' : 'Chưa có sổ thu'}</span> : vndExact(l.revenue)) },
            { title: 'Lượt khách', key: 'visits', align: 'right', responsive: ['md'], render: (_, l) => l.visits ?? '–' },
            ...(lines.some((l) => l.waiting > 0) ? [{ title: 'Đang chờ duyệt', key: 'waiting', align: 'right' as const, responsive: ['md' as const], render: (_: unknown, l: DayLine) => (l.waiting ? vndExact(l.waiting) : '–') }] : []),
          ]}
        />
        <Fold all={lines.length} open={open} onOpen={setOpen} name="ngày" />
      </div>
    </div>
  );
}

function MonthsTab({ months, month, onMonth }: { months: Months; month: string; onMonth: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  if (months.err) return <Alert type="error" showIcon title={`Không tải được các tháng: ${months.err}`} />;
  if (!months.data) return <Loading />;
  const lines = monthLines(months.data.months);
  const rows = [...lines].reverse();
  const year = lines.at(-1)?.month.slice(0, 4) ?? '';
  const tip = (i: number): ReactNode => {
    const l = lines[i];
    return (
      <>
        <div className="r">
          <b>{range(l.bar.from, l.bar.to, year)}</b>
          <Change share={l.change} />
        </div>
        <div className="r">
          <b>{l.total === null ? 'chưa có sổ thu' : money(l.now)}</b>
          <span>{l.before === null ? 'chưa đủ số liệu năm trước' : `năm trước ${money(l.before)}`}</span>
        </div>
      </>
    );
  };
  return (
    <div className="hg-split">
      <div>
        <div className="hg-lg" style={{ margin: '0 0 4px' }}>
          <span>
            <i className="hg-sq" />
            12 tháng gần nhất
          </span>
          <span>
            <i className="hg-sq o" />
            Cùng tháng năm trước
          </span>
        </div>
        {lines.length > 0 && (
          <PairBars pairs={lines.map((l) => ({ now: l.now, before: l.before ?? 0 }))} name={(i, w) => `${w < 44 ? '' : 'Th'}${Number(lines[i].month.slice(5))}`} tip={tip} label="Doanh thu 12 tháng gần nhất và cùng tháng năm trước. Dùng phím mũi tên để xem từng tháng." />
        )}
      </div>
      <div>
        <p className="hg-lb" style={{ margin: '0 0 8px' }}>
          So cùng số ngày, chỉ tính ngày có sổ thu ở cả hai năm. Bấm vào tháng để mở.
        </p>
        <Table<MonthLine>
          size="small"
          rowKey="month"
          dataSource={open ? rows : rows.slice(0, ROWS)}
          pagination={false}
          onRow={(l) => (l.total === null ? {} : { onClick: () => onMonth(l.month), style: { cursor: 'pointer' } })}
          columns={[
            {
              title: 'Tháng',
              key: 'month',
              render: (_, l) =>
                l.total === null ? (
                  monthName(l.month)
                ) : (
                  <button type="button" className="hg-b hg-name" aria-current={l.month === month || undefined}>
                    {l.month === month ? <b>{monthName(l.month)}</b> : monthName(l.month)}
                  </button>
                ),
            },
            { title: 'Doanh thu', key: 'now', align: 'right', render: (_, l) => (l.total === null ? <span className="hg-lb">Chưa có sổ thu</span> : vndExact(l.total)) },
            { title: 'Cùng tháng năm trước', key: 'before', align: 'right', responsive: ['md'], render: (_, l) => <span style={{ color: 'var(--ink2)' }}>{l.before === null ? '–' : vndExact(l.before)}</span> },
            { title: 'Tăng, giảm', key: 'change', align: 'right', render: (_, l) => <Change share={l.change} /> },
          ]}
        />
        <Fold all={rows.length} open={open} onOpen={setOpen} name="tháng" />
      </div>
    </div>
  );
}

/** Everything of the month shown, in one file: days, months, hóa đơn and their items. */
function ExcelButton({ branch, data, months }: { branch: SalesBranch; data: BranchMonthData; months: MonthsData | null }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const [{ toXlsx, download }, { branchSheets }, bills] = await Promise.all([import('../sales/xlsx'), import('../sales/branchFile'), loadAllBills(branch.code, data.month!)]);
      download(`${branch.code}-${data.month}.xlsx`, toXlsx(branchSheets(branch, data, months!.months, bills)));
      message.success('Đã tải file Excel.');
    } catch (e) {
      message.error(`Chưa xuất được: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button icon={<DownloadOutlined />} loading={busy} disabled={!months} onClick={() => void save()} style={{ height: 44 }}>
      Xuất Excel
    </Button>
  );
}

function Message({ branch: b, date }: { branch: BranchMonth; date: string }) {
  const { message } = App.useApp();
  const text =
    `${b.code} ${b.name.split(' · ').at(-1)}: đến hết ${dm(date)} thu ${money(b.revenueMonth)}, ` +
    (b.remaining === 0 ? 'đã đạt KPI tháng.' : `còn thiếu ${money(b.remaining)} so với KPI tháng.${b.needPerDay === null ? '' : ` ${b.daysLeft} ngày còn lại mỗi ngày cần ${money(b.needPerDay)}.`}`);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      message.success('Đã chép. Dán vào Zalo để gửi.');
    } catch {
      message.error('Chưa chép được, bạn thử lại nhé.');
    }
  };
  return (
    <Button type="primary" onClick={() => void copy()} className="hg-copy">
      Chép lời nhắn cho chi nhánh
    </Button>
  );
}
