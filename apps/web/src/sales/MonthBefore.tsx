// Under the month's revenue on Kinh doanh and Tổng quan: up or down against the same days of the month before.
// Same numbers as the tab "Tháng" of "So với kỳ trước", so the two never disagree.
import { Change } from '../look/Look';
import { compareLines, gapWords, type useCompare } from './compare';
import { money, vndExact } from './sales';

export function MonthBefore({ data, codes }: { data: ReturnType<typeof useCompare>; codes: string[] }) {
  if (data.err) return <p className="hg-lb hg-mb">Không tải được phần so với tháng trước.</p>;
  if (!data.periods) return <p className="hg-lb hg-mb">Đang so với tháng trước…</p>;
  const line = compareLines(data.periods, new Set(codes)).find((l) => l.key === 'month');
  if (!line || line.now === null || line.before === null) return <p className="hg-lb hg-mb">Chưa đủ sổ thu tháng trước để so sánh.</p>;
  return (
    <div className="hg-lb hg-mb" title="Chỉ tính ngày chi nhánh có sổ thu ở cả hai tháng.">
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
        <p>
          So trên {line.matched.toLocaleString('vi-VN')}/{line.days.toLocaleString('vi-VN')} ngày sổ có ở cả hai tháng
        </p>
      )}
    </div>
  );
}
