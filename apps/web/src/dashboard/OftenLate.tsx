// "Hay đi trễ": late 3 times or more in the 7 days up to the day of the page. Our own limit, so the block says it.
import { useState } from 'react';
import dayjs from 'dayjs';
import { dm } from '../sales/view';
import { StaffLink } from '../search/staffLink';
import { addressOf } from '../text';
import { ATTENTION_LATE_DAYS, type TopLate } from './attendanceDay';

const FIRST = 5;

export function OftenLate({ people, date }: { people: TopLate[]; date: string }) {
  const [all, setAll] = useState(false);
  return (
    <section className="hg-card">
      <h2 className="hg-h">Hay đi trễ</h2>
      <p className="hg-lb">
        Từ {ATTENTION_LATE_DAYS} lần trở lên trong 7 ngày, {dm(dayjs(date).subtract(6, 'day').format('YYYY-MM-DD'))} đến {dm(date)}
      </p>
      {people.length === 0 && <p className="cc-none">Không ai trễ nhiều như vậy.</p>}
      <ul className="cc-p">
        {people.slice(0, all ? undefined : FIRST).map((t) => (
          <li key={t.staffId}>
            <div>
              <StaffLink id={t.staffId}>{t.name}</StaffLink>
              <small>{addressOf(t.branchName)}, tổng {t.lateMin} phút</small>
            </div>
            <span>
              <b className="hg-n">{t.lateDays}</b> lần
            </span>
          </li>
        ))}
      </ul>
      {people.length > FIRST && (
        <button type="button" className="hg-b hg-lk cc-rest" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Thu gọn' : `Xem đủ ${people.length} người`}
        </button>
      )}
    </section>
  );
}
