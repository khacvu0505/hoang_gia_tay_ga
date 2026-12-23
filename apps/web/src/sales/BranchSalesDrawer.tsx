// One branch in Kinh doanh: its month, what it still needs, how it compares with the periods before, and a message ready to send.
import { App, Button, Drawer, Grid } from 'antd';
import dayjs from 'dayjs';
import { go } from '../App';
import { MonthWave } from '../charts/MonthWave';
import { BrandDot, Change, TickBar } from '../look/Look';
import { GROUPS } from './BranchTable';
import { compareLines, PERIOD_NAME, type useCompare } from './compare';
import { Money } from './MonthPanel';
import { money, paceOn, pct1, vndExact, type BranchDaySales, type BranchMonth } from './sales';
import { dm, monthView } from './view';

export function BranchSalesDrawer({ branch, rows, compare, date, brands, onClose }: { branch: BranchMonth | null; rows: BranchDaySales[]; compare: ReturnType<typeof useCompare>; date: string; brands: string[]; onClose: () => void }) {
  const wide = Grid.useBreakpoint().md;
  return (
    <Drawer open={branch !== null} onClose={onClose} size={wide ? 456 : '100%'} title={branch && branch.name.split(' · ').at(-1)} footer={branch && <Message branch={branch} date={date} />} destroyOnHidden>
      {branch && <Detail branch={branch} rows={rows} compare={compare} date={date} brands={brands} />}
    </Drawer>
  );
}

function Detail({ branch: b, rows, compare, date, brands }: { branch: BranchMonth; rows: BranchDaySales[]; compare: ReturnType<typeof useCompare>; date: string; brands: string[] }) {
  const v = monthView([b], rows, date);
  const month = dayjs(date).month() + 1;
  const lines = compare.periods ? compareLines(compare.periods, new Set([b.code])) : [];
  return (
    <div className="hg-enter">
      <div>
        <p className="hg-lb">
          <BrandDot brand={b.brand} brands={brands} />
          {b.brand}, {b.code}
        </p>
        <p className="hg-lb" style={{ marginTop: 14 }}>
          {GROUPS.find((g) => g.status === b.status)!.name}. Doanh thu tháng {month}
        </p>
        <div className="hg-n hg-dn" title={vndExact(b.revenueMonth)}>
          <Money v={b.revenueMonth} />
        </div>
        <p className="hg-lb hg-kp">
          <TickBar share={b.reached} grow />
          {pct1(b.reached)} KPI, đến {dm(date)} cần {pct1(paceOn(date))}
        </p>
      </div>
      <div style={{ margin: '20px 0 6px' }}>
        <MonthWave values={v.perDay} days={v.inMonth} month={month} need={v.lack ? v.need : null} size={{ height: 150, top: 24 }} label={`Doanh thu từng ngày của ${b.name} trong tháng ${month}`} />
      </div>
      <p className="hg-say" style={{ fontSize: 15 }}>
        Đang thu trung bình <b>{money(v.average)}</b> mỗi ngày.{' '}
        {b.remaining === 0 ? (
          <b>Đã đạt KPI tháng.</b>
        ) : v.need === null ? (
          <>
            Hết tháng còn thiếu <b>{money(b.remaining)}</b>.
          </>
        ) : (
          <>
            Muốn đạt KPI thì {v.left} ngày còn lại mỗi ngày cần <b>{money(v.need)}</b>
            {v.need > v.average ? `, nhiều hơn hiện nay ${money(v.need - v.average)}.` : '.'}
          </>
        )}
        {b.missing.length > 0 && ` Chưa có sổ thu ${b.missing.length} ngày: ${b.missing.map(dm).join(', ')}. Các ngày này đang tính là 0.`}
      </p>
      <dl className="hg-dl">
        <Line name="KPI tháng">
          <a onClick={() => go('kpi-targets', `branch=${b.code}`)} style={{ fontSize: 14, marginRight: 12 }}>
            Sửa
          </a>
          <span className="hg-n">{money(b.target)}</span>
        </Line>
        <Line name="Còn thiếu">
          <span className="hg-n">{b.remaining ? money(b.remaining) : 'đã đạt'}</span>
        </Line>
        <Line name="Số lượt khách tháng này">
          <span className="hg-n">{b.visitsMonth.toLocaleString('vi-VN')}</span>
        </Line>
        {lines.map((l) => (
          <Line key={l.key} name={`${PERIOD_NAME[l.key].now} so với ${PERIOD_NAME[l.key].before.toLowerCase()}`}>
            <span className="hg-n">{l.change === null ? <span className="hg-same">chưa đủ số liệu</span> : <Change share={l.change} />}</span>
          </Line>
        ))}
      </dl>
    </div>
  );
}

const Line = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
);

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
    <Button type="primary" size="large" block onClick={() => void copy()} style={{ height: 48 }}>
      Chép lời nhắn cho chi nhánh
    </Button>
  );
}
