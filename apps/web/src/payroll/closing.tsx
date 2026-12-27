// What is said before a month is closed.
import { monthLabel, vnNumber } from '../dashboard/month';
import { manyOff, type PayBook, vnd } from './pay';
import { sumOf } from './sums';

export function closingQuestion(book: PayBook) {
  const all = sumOf(book.rows);
  const without = book.rows.length - all.people;
  const noData = book.rows.filter((r) => r.pay && r.attendance?.noData).length;
  const extra = manyOff(book).filter((r) => !r.line.noExtra).length;
  const below = book.rows.filter((r) => (r.pay?.net ?? 0) < 0);
  return {
    title: `Chốt lương tháng ${monthLabel(book.month)}?`,
    content: (
      <>
        <p>{all.people} người, tất cả chi nhánh, còn phải trả {vnd(all.net)} đ.</p>
        <p>Sau khi chốt, sửa chấm công không làm đổi lương tháng này nữa. Chủ công ty có thể mở lại.</p>
        {below.length > 0 && <p><b>{below.length} người có thực nhận âm:</b> {below.slice(0, 3).map((r) => r.name).join(', ')}{below.length > 3 && ` và ${below.length - 3} người khác`}. Nên xem lại trước khi chốt.</p>}
        {extra > 0 && <p>{extra} người nghỉ hơn {vnNumber(book.rule.freeOff)} ngày bị trừ thêm.</p>}
        {without > 0 && <p>{without} người chưa có lương sẽ không nằm trong bảng.</p>}
        {(noData > 0 || book.emptyDays.length > 0) && <p>Còn ngày chưa nhập chấm công. Những ngày đó được tính như đi làm đủ.</p>}
      </>
    ),
    okText: 'Chốt lương',
    cancelText: 'Để sau',
  };
}
