import { App, Button } from 'antd';
import { type BranchMonth, vndExact } from '../sales';
import { dm } from '../view';

/** The words for the Zalo of the branch, one press away. */
export function CopyMessage({ branch: b, date }: { branch: BranchMonth; date: string }) {
  const { message } = App.useApp();
  const text =
    `${b.code} ${b.name.split(' · ').at(-1)}: đến hết ${dm(date)} thu ${vndExact(b.revenueMonth)}, ` +
    (b.remaining === 0 ? 'đã đạt KPI tháng.' : `còn thiếu ${vndExact(b.remaining)} so với KPI tháng.${b.needPerDay === null ? '' : ` ${b.daysLeft} ngày còn lại mỗi ngày cần ${vndExact(b.needPerDay)}.`}`);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      message.success('Đã chép. Dán vào Zalo để gửi.');
    } catch {
      message.error('Chưa chép được, bạn thử lại nhé.');
    }
  };
  return (
    <Button type="primary" onClick={() => void copy()}>
      Chép lời nhắn cho chi nhánh
    </Button>
  );
}
