// Tổng quan (company): what the owner opens in the morning. Money first, then people, then what needs a call, then whether the data is complete.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Empty } from 'antd';
import dayjs from 'dayjs';
import { api } from '../api';
import { go } from '../App';
import { MonthWave } from '../charts/MonthWave';
import { PeopleStrip } from '../charts/PeopleTicks';
import { STATUS_COLOR } from '../charts/palette';
import { buildAttention, loadAttendanceDay, type Attention, type AttendanceDay, type Meta } from '../dashboard/attendanceDay';
import { dayStory, dayTotals } from '../dashboard/DayPanel';
import { AttendanceNoteLine, AttentionList, greeting } from '../dashboard/parts';
import { PhotoTrouble } from '../ledger/PhotoTrouble';
import { Loading, Page, PageHead, TickBar } from '../look/Look';
import { useCountUp } from '../look/motion';
import { useCompare } from '../sales/compare';
import { MonthBefore } from '../sales/MonthBefore';
import { NextStep } from '../sales/NextStep';
import { Money, Story } from '../sales/MonthPanel';
import { behindBranches, branchMonth, money, paceOn, pct1, vndExact } from '../sales/sales';
import { useDataMonthTargets } from '../sales/kpiTargets';
import { useSales } from '../sales/useSales';
import { bookGaps, dm, gapsShort, monthView, weekday, weekdayIn } from '../sales/view';

const fmt = (d: string) => dayjs(d).format('DD/MM/YYYY');

export function OverviewPage() {
  const [meta, setMeta] = useState<Meta | undefined>(undefined);
  const [day, setDay] = useState<AttendanceDay | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const sales = useSales();
  const compare = useCompare(sales.lastDate);
  const targets = useDataMonthTargets(sales.branches, sales.lastDate);
  const month = useMemo(() => (sales.branches && sales.lastDate ? branchMonth(sales.branches, sales.days, sales.lastDate, targets) : null), [sales.branches, sales.days, sales.lastDate, targets]);
  const view = useMemo(() => (month && sales.lastDate ? monthView(month, [...sales.earlier, ...sales.days], sales.lastDate) : null), [month, sales.earlier, sales.days, sales.lastDate]);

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

  const salesReady = sales.branches !== null || sales.err !== null;
  const dayReady = day !== null || meta === null || err !== null;
  const failed = err && <Alert type="error" showIcon title={`Không tải được chấm công: ${err}`} />;
  if (!salesReady || !dayReady) return <Loading />;

  const { noBook, waits } = view ?? { noBook: [], waits: [] };
  const names = (a: typeof noBook, b: typeof noBook) => (sales.lastDate ? bookGaps(a.map((m) => m.name), b.map((m) => m.name), sales.lastDate) : []);
  // Sales items go after the attendance ones. First what is missing: without a sổ thu a branch only looks slow.
  const attention: Attention[] = [
    ...(day ? buildAttention(day) : []),
    ...names(noBook, []).map((text) => ({ key: 'sales-no-book', tag: 'Thiếu sổ thu', text, open: () => go('sales') })),
    ...names([], waits).map((text) => ({ key: 'sales-waits', tag: 'Chờ duyệt', text, open: () => go('ledger') })),
    ...(month && sales.lastDate ? behindBranches(month) : []).map((m) => ({
      key: `sales-${m.code}`,
      tag: 'Chậm KPI',
      text: `${m.code} ${m.name.split(' · ').at(-1)}: đạt ${pct1(m.reached)}, đến ${dm(sales.lastDate!)} cần ${pct1(paceOn(sales.lastDate!))}, còn thiếu ${money(m.remaining)}${m.missing.length ? ` (chưa có sổ thu ${m.missing.length} ngày)` : ''}`,
      open: () => go('sales', `branch=${m.code}`),
    })),
  ];

  const received = day?.branches.filter((b) => b.sourceStatus === 'received').length ?? 0;
  const branchTotal = day?.branches.filter((b) => b.staffTotal > 0 && b.sourceStatus !== 'closed').length ?? 0;
  const closed = day?.branches.filter((b) => b.sourceStatus === 'closed').length ?? 0;

  return (
    <Page>
      <PageHead title={greeting()}>
        Hôm nay {weekday(vnToday()).replace('Thứ', 'thứ')}, {fmt(vnToday())}. <AttendanceNoteLine lastDate={meta?.lastDate} />
      </PageHead>
      <PhotoTrouble onOpen={() => go('ledger', 'upload=1')} />
      {failed}

      {view && sales.lastDate ? (
        <SalesPanel view={view} compare={compare} codes={month!.map((m) => m.code)} date={sales.lastDate} sample={sales.sample} />
      ) : (
        <section className="hg-panel" style={{ paddingBottom: 20 }}>
          <Empty description={sales.err ? `Không tải được doanh thu: ${sales.err}` : 'Chưa có dòng sổ thu nào được duyệt.'}>{!sales.err && <NextStep waiting={sales.waiting.lines} />}</Empty>
        </section>
      )}
      {day && meta ? (
        <PeoplePanel day={day} date={meta.lastDate} />
      ) : (
        !err && (
          <section className="hg-panel" style={{ paddingBottom: 20 }}>
            <Empty description="Chưa có số liệu chấm công.">
              <a onClick={() => go('upload')}>Nhập chấm công</a>
            </Empty>
          </section>
        )
      )}

      <section className="hg-duo" style={{ marginTop: 0 }}>
        <div className="hg-card">
          <h2 className="hg-h" style={{ marginBottom: 6 }}>
            Cần chú ý
          </h2>
          {!day && !month ? <p className="hg-lb">Có số liệu rồi, chỗ này sẽ báo ai trễ nhiều và chi nhánh nào đang chậm.</p> : <AttentionList items={attention} />}
        </div>
        <div className="hg-mv">
          <h2 className="hg-h" style={{ padding: '0 10px 8px' }}>
            Số liệu đã về đủ chưa
          </h2>
          <Source name="Chấm công" ok={day !== null && received === branchTotal} state={!day ? 'chưa có' : received === branchTotal ? `đủ ${branchTotal} chi nhánh` : `thiếu ${branchTotal - received}/${branchTotal} chi nhánh`}>
            {meta && `Ngày mới nhất ${fmt(meta.lastDate)}${closed > 0 ? `, ${closed} chi nhánh nghỉ` : ''}${day?.lastUpload ? `, nhập lúc ${dayjs(day.lastUpload).format('HH:mm DD/MM')}` : ''}. `}
            <a onClick={() => go('upload')}>Nhập chấm công</a>
          </Source>
          <Source name="Sổ thu" ok={month !== null && noBook.length + waits.length === 0} state={!month ? 'chưa có' : (gapsShort(noBook.length, waits.length) ?? `đủ ${month.length} chi nhánh`)}>
            {sales.lastDate && `Ngày mới nhất ${fmt(sales.lastDate)}${sales.sample ? ', có số liệu mẫu' : ''}. `}
            {sales.waiting.lines > 0 && <a onClick={() => go('ledger')}>{sales.waiting.lines} dòng chờ duyệt</a>}
          </Source>
        </div>
      </section>
    </Page>
  );
}

/** Today in Vietnam, whatever the computer is set to. */
const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

function SalesPanel({ view, compare, codes, date, sample }: { view: NonNullable<ReturnType<typeof monthView>>; compare: ReturnType<typeof useCompare>; codes: string[]; date: string; sample: boolean }) {
  const month = dayjs(date).month() + 1;
  const k = useCountUp();
  const share = view.revenue / (view.target || 1);
  const lacking = view.noBook.length + view.waits.length;
  const phone = window.innerWidth < 768;
  return (
    <section className="hg-panel">
      <div className="hg-top">
        <div>
          <p className="hg-lb">
            Doanh thu tháng {month}, đến hết {dm(date)}
            {sample && ', có số liệu mẫu'}
          </p>
          <div className="hg-n hg-big" title={vndExact(view.revenue)}>
            <Money v={view.revenue * k} unitOf={view.revenue} />
          </div>
          <p className="hg-lb hg-kp">
            <TickBar share={share} />
            {pct1(share)} của KPI {money(view.target)}
          </p>
          <MonthBefore data={compare} codes={codes} />
        </div>
        <p className="hg-say">
          <Story view={view} who={`Tháng ${month}`} date={date} />{' '}
          <button type="button" className="hg-b hg-lk" onClick={() => go('sales')}>
            Xem kinh doanh
          </button>
        </p>
        <div className="hg-need">
          <p className="hg-lb">
            {weekday(date)} {dm(date)}
          </p>
          <span className="hg-n">{view.perDay.at(-1) == null ? '–' : <Money v={view.perDay.at(-1)!} />}</span>
          {lacking > 0 && <p className="hg-lb">mới có {codes.length - lacking}/{codes.length} chi nhánh</p>}
        </div>
      </div>
      <MonthWave values={view.perDay} days={view.inMonth} month={month} need={view.lack ? view.need : null} size={phone ? { height: 150, top: 34 } : { height: 140, top: 28 }} label={`Doanh thu từng ngày trong tháng ${month}. Dùng phím mũi tên để xem từng ngày.`} />
    </section>
  );
}

function PeoplePanel({ day, date }: { day: AttendanceDay; date: string }) {
  const t = dayTotals(day.branches);
  const k = useCountUp();
  const average = day.days14.length > 1 ? day.days14.reduce((a, d) => a + d.absent, 0) / day.days14.length : null;
  const part = (list: string, n: number, word: string, color: string) => (
    <button type="button" className="hg-b" onClick={() => go('attendance', `list=${list}`)}>
      <i className="hg-key" style={{ background: color }} />
      <b>{n}</b> {word}
    </button>
  );
  return (
    <section className="hg-panel">
      <div className="hg-top">
        <div>
          <p className="hg-lb">
            Đi làm {weekdayIn(date)} {dm(date)}
          </p>
          <div className="hg-n hg-big">
            {Math.round(t.present * k)}
            <small>/ {t.total} người</small>
          </div>
        </div>
        <p className="hg-say">
          {dayStory(t, average).map((p, i) => (p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}
          <button type="button" className="hg-b hg-lk" onClick={() => go('attendance')}>
            Xem chấm công
          </button>
        </p>
        <div className="hg-side" />
      </div>
      <PeopleStrip people={t} />
      <div className="hg-lg">
        {part('absent', t.absent, 'vắng', STATUS_COLOR.absent)}
        {part('late', t.late, 'trễ', STATUS_COLOR.late)}
        {part('on_time', t.present - t.late, 'đúng giờ', STATUS_COLOR.on_time)}
        {t.off > 0 && part('off', t.off, 'nghỉ', STATUS_COLOR.off)}
      </div>
    </section>
  );
}

function Source({ name, ok, state, children }: { name: string; ok: boolean; state: string; children: ReactNode }) {
  return (
    <div style={{ borderTop: '1px solid var(--line)', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <span>{name}</span>
        <span className="hg-n" style={{ color: ok ? 'var(--ink)' : 'var(--acc)' }}>
          {state}
        </span>
      </div>
      <p className="hg-lb">{children}</p>
    </div>
  );
}
