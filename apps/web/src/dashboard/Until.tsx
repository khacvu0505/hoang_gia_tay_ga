// The line under the name of Chấm công: up to which day the numbers are in, and which days are missing.
import dayjs from 'dayjs';
import { go } from '../App';
import { companyClosedReason, type Closure } from '../closures/closures';
import { missingDays, missingWords, vnToday } from '../sales/pace';
import { dm, weekday } from '../sales/view';

const full = (d: string) => `${weekday(d)} ${dayjs(d).format('DD/MM/YYYY')}`;

export function Until({ date, lastDate, closures, onNewest }: { date: string; lastDate: string; closures: Closure[]; onNewest: () => void }) {
  if (date !== lastDate) {
    return (
      <>
        {full(date)}. <a onClick={onNewest}>Về ngày mới nhất ({dm(lastDate)})</a>
      </>
    );
  }
  const closed = (d: string) => companyClosedReason(closures, d);
  const all = missingDays(lastDate, vnToday(), () => false);
  const shut = all.filter(closed);
  const missing = missingWords(all.filter((d) => !closed(d)));
  return (
    <>
      Đến hết {full(lastDate)}.
      {shut.length > 0 && ` Cả công ty nghỉ ${missingWords(shut)!.replace(/^chưa có /, '')} (${closed(shut[0])}).`}
      {missing && (
        <>
          {' '}Chưa có chấm công <b className="cc-gap">{missing.replace(/^chưa có /, '')}</b>. <a onClick={() => go('upload')}>Nhập chấm công</a>
        </>
      )}
    </>
  );
}
