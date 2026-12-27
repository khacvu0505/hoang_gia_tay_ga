// Under the month's revenue on Kinh doanh and Tổng quan: up or down against the same days of the month before.
// Same numbers as the tab "Tháng" of "So với kỳ trước", so the two never disagree.
import { Change } from '../look/Look';
import { comparedShare, compareLines, gapWords, type useCompare } from './compare';
import { money, vndExact } from './sales';

/** `oneLine`: where the list "So với trước đây" is on the same page, which has the rest and says what cannot be compared. */
export function MonthBefore({ data, codes, oneLine }: { data: ReturnType<typeof useCompare>; codes: string[]; oneLine?: boolean }) {
  if (oneLine && !data.periods) return null;
  if (data.err) return <p className="hg-lb hg-mb">Không tải được phần so với tháng trước.</p>;
  if (!data.periods) return <p className="hg-lb hg-mb">Đang so với tháng trước…</p>;
  const line = compareLines(data.periods, new Set(codes)).find((l) => l.key === 'month');
  if (oneLine) {
    if (!line || line.change === null || line.before === null) return null;
    return (
      <p className={data.loading ? 'hg-lb hg-old' : 'hg-lb'}>
        <Change share={line.change} /> so với cùng kỳ tháng trước ({money(line.before)})
      </p>
    );
  }
  if (!line || line.now === null || line.before === null) return <p className="hg-lb hg-mb">Chưa đủ sổ thu tháng trước để so sánh.</p>;
  return (
    <div className={data.loading ? 'hg-lb hg-mb hg-old' : 'hg-lb hg-mb'} title="Chỉ tính ngày chi nhánh có sổ thu ở cả hai tháng.">
      <p>
        <b className="hg-n">
          <Change share={line.change} />
        </b>{' '}
        so với cùng kỳ tháng trước
      </p>
      <p>
        {line.datesBefore} thu <b title={vndExact(line.before)}>{money(line.before)}</b>, {gapWords(line.now, line.before)}
      </p>
      {line.matched < line.days && (
        <p>Chỉ so được {comparedShare(line)} số ngày, các ngày còn lại tháng trước chưa có sổ thu</p>
      )}
    </div>
  );
}
