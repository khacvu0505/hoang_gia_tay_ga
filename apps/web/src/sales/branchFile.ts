// The Excel file of one branch, for a month or chosen days: the same numbers as on its page, in full đồng.
import dayjs from 'dayjs';
import { BILL_STATE, type BranchBill, type BranchMonthData, dayLines, monthLines, monthName, type MonthRow, type Span, spanName } from './branch';
import type { Cell, SheetData } from './xlsx';

const heads = (...names: string[]): Cell[] => names.map((bold) => ({ bold }));
const pct = (x: number | null) => (x === null ? null : `${x > 0 ? '+' : ''}${(x * 100).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);

export function branchSheets(branch: { code: string; name: string }, data: BranchMonthData, months: MonthRow[], bills: { total: number; bills: BranchBill[] }): SheetData[] {
  const to = data.to!;
  const span: Span = data.month ?? [data.from!, to];
  const when = spanName(span);
  const top = (what: string, ...notes: string[]): Cell[][] => [[{ bold: `${branch.code} ${branch.name}: ${what}` }], ...notes.map((n) => [n]), []];
  const sample = data.days.some((d) => d.sample) ? ['Có số liệu mẫu, không phải số thật.'] : [];
  const days = dayLines(data, to, data.month ? undefined : data.from!).reverse();
  return [
    {
      name: 'Theo ngày',
      widths: [13, 17, 12, 20],
      rows: [
        ...top(data.month ? `doanh thu từng ngày ${when}, đến hết ${dayjs(to).format('DD/MM/YYYY')}` : `doanh thu ${when}`, 'Đơn vị: đồng. Chỉ tính các dòng sổ thu đã duyệt.', ...sample),
        heads('Ngày', 'Doanh thu', 'Lượt khách', 'Ghi chú'),
        ...days.map((d): Cell[] => [{ day: d.date }, d.revenue, d.visits, d.state === 'no-book' ? 'Chưa có sổ thu' : d.state === 'waits' ? 'Chờ duyệt' : null]),
        [{ bold: 'Cộng' }, days.reduce((a, d) => a + (d.revenue ?? 0), 0)],
      ],
    },
    {
      name: 'Theo tháng',
      widths: [12, 18, 22, 26, 12],
      rows: [
        ...top('doanh thu 12 tháng', 'Đơn vị: đồng. Phần so sánh chỉ tính những ngày có sổ thu ở cả hai năm.', ...sample),
        heads('Tháng', 'Doanh thu', 'Phần được so sánh', 'Cùng tháng năm trước', 'Tăng, giảm'),
        ...monthLines(months).map((m): Cell[] => [monthName(m.month), m.total, m.before === null ? null : m.now, m.before, pct(m.change)]),
      ],
    },
    {
      name: 'Hóa đơn',
      widths: [10, 13, 16, 11, 14, 14, 24, 15, 22, 40],
      rows: [
        ...top(`hóa đơn ${when}`, 'Hóa đơn chỉ để đối chiếu, không cộng vào doanh thu.', ...(bills.total > bills.bills.length ? [`Chỉ có ${bills.bills.length} trong ${bills.total} hóa đơn.`] : []), ...sample),
        heads('Số', 'Ngày', 'Ngày trên giấy', 'Biển số', 'Loại xe', 'Điện thoại', 'Khách', 'Tổng', 'Trạng thái', 'Ghi chú'),
        ...bills.bills.map((b): Cell[] => [b.serial, b.date && { day: b.date }, b.paperDate && { day: b.paperDate }, b.plate, b.bike, b.phone, b.customerName, b.total, BILL_STATE[b.state], b.notes]),
      ],
    },
    {
      name: 'Chi tiết hóa đơn',
      widths: [12, 13, 11, 44, 15],
      rows: [
        ...top(`từng món trên hóa đơn ${when}`, ...sample),
        heads('Số hóa đơn', 'Ngày', 'Biển số', 'Việc làm', 'Giá'),
        ...bills.bills.flatMap((b) => b.items.map((i): Cell[] => [b.serial, b.date && { day: b.date }, b.plate, i.work ?? '(không đọc được)', i.amount])),
      ],
    },
  ];
}
