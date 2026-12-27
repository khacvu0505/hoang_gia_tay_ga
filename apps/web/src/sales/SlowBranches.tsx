// "Chi nhánh nào đang chậm?": who to call first. Three groups, the slowest on top; those in time are folded. A row opens the branch.
import { BrandDot, Change, TickBar } from '../look/Look';
import { compareLines, type Period } from './compare';
import { FAR_BEHIND, GROUPS, moneyColumn, paceOn, pct1, type BranchMonth } from './sales';
import { dm } from './view';
import './sales.css';

type Props = {
  shops: BranchMonth[];
  date: string;
  brands: string[];
  /** The month against the one before, per branch; null = not there. */
  month: Period | null;
  /** The group in time, open or not; null = nobody chose, then it is open only when no branch is slow. */
  open: boolean | null;
  onOpen: (open: boolean) => void;
  onBranch: (code: string) => void;
};
export function SlowBranches({ shops, date, brands, month, open, onOpen, onBranch }: Props) {
  const pace = paceOn(date);
  const slowFirst = [...shops].sort((a, b) => a.reached - b.reached);
  const slow = shops.some((s) => s.status !== 'ahead');
  const all = open ?? !slow;
  const change = new Map(shops.map((s) => [s.code, month && compareLines([month], new Set([s.code]))[0].change]));
  const compared = [...change.values()].some((c) => c !== null); // a column of dashes says nothing
  return (
    <section className="hg-card sl-tb">
      <h2 className="hg-h">Chi nhánh nào đang chậm?</h2>
      <p className="hg-lb">
        {!slow && 'Không có, mọi chi nhánh đều kịp KPI. '}
        Vạch đứng là mức cần đạt đến {dm(date)} ({pct1(pace)}). Bấm một chi nhánh để xem chi tiết.
      </p>
      <table className={compared ? 'sl-t' : 'sl-t no-past'}>
        <thead>
          <tr>
            <th>Chi nhánh</th>
            <th>Đạt KPI</th>
            <th className="r">Doanh thu</th>
            {compared && <th className="r">So với tháng trước</th>}
            <th className="r">Còn thiếu</th>
            <th>
              <span className="hg-sr">Mở</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {GROUPS.map(({ status, name }) => {
            const rows = slowFirst.filter((s) => s.status === status);
            if (rows.length === 0) return null;
            const folds = status === 'ahead' && slow;
            const gone = folds && !all ? rows.filter((s) => s.dayState !== 'ok').length : 0;
            return [
              <tr key={status} className="gr">
                <td colSpan={compared ? 6 : 5}>
                  <div>
                    <b>{name}</b>
                    <span>
                      {rows.length} chi nhánh
                      {status === 'behind' && `, dưới ${pct1(pace * FAR_BEHIND)} KPI (mức tạm đặt)`}
                      {gone > 0 && `, ${gone} nơi chưa có sổ ${dm(date)}`}
                    </span>
                    {folds && (
                      <button type="button" className="hg-b hg-lk" aria-expanded={all} onClick={() => onOpen(!all)}>
                        {all ? 'Thu gọn' : 'Xem'}
                      </button>
                    )}
                  </div>
                </td>
              </tr>,
              ...(folds && !all ? [] : rows).map((s) => (
                <tr key={s.code} data-code={s.code} className="rw" onClick={() => onBranch(s.code)}>
                  <td className="nm">
                    {/* The row opens with a click; this button is for the keyboard and lets the click through to the row. */}
                    <button type="button" className="hg-b" title={`${s.code}, ${s.brand}`}>
                      <BrandDot brand={s.brand} brands={brands} />
                      <b>{s.name.split(' · ').at(-1)}</b>
                    </button>
                    {s.dayState !== 'ok' && <em>{s.dayState === 'waits' ? 'chờ duyệt' : 'chưa có sổ'} {dm(date)}</em>}
                  </td>
                  <td className="kpi">
                    <span>
                      <TickBar share={s.reached} need={pace} />
                      <b className="hg-n">{pct1(s.reached)}</b>
                    </span>
                  </td>
                  <td className="hg-n r rev">{moneyColumn(s.revenueMonth)}</td>
                  {compared && (
                    <td className="r past">
                      <Change share={change.get(s.code) ?? null} />
                      <span className="only-phone"> so với tháng trước</span>
                    </td>
                  )}
                  <td className="r lack">
                    {s.remaining > 0 ? (
                      <>
                        <span className="only-phone">còn thiếu </span>
                        <span className="hg-n">{moneyColumn(s.remaining)}</span>
                      </>
                    ) : (
                      'đã đạt'
                    )}
                  </td>
                  <td className="go">
                    <svg viewBox="0 0 24 24" aria-hidden>
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </td>
                </tr>
              )),
            ];
          })}
        </tbody>
      </table>
    </section>
  );
}
