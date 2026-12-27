// Đi làm on Tổng quan: how many came, and the names behind "vắng" and "trễ" with their branch, to know whom to call. The board per branch is on Chấm công.
import { go } from '../App';
import { STATUS_COLOR } from '../charts/palette';
import { toAsk } from '../dashboard/BranchDayBoard';
import type { AttendanceDay } from '../dashboard/attendanceDay';
import { dayTotals } from '../dashboard/DayPanel';
import type { Person } from '../dashboard/dayLists';
import { useCountUp } from '../look/motion';
import { StaffLink } from '../search/staffLink';
import { dm, weekdayIn } from '../sales/view';
import { addressOf } from '../text';
import { Arrow, type Shown } from './ItemsWindow';

const MOST = 6; // of each list; the window has all of them

/** `people` null = the names could not be loaded: the numbers still stand, and a press goes to Chấm công. */
export function PeopleToday({ day, people, date, phone, onShow }: { day: AttendanceDay; people: Person[] | null; date: string; phone: boolean; onShow: (s: Shown) => void }) {
  const t = dayTotals(day.branches);
  const k = useCountUp();
  const ask = people && toAsk(day.branches, people);
  const street = new Map(day.branches.map((b) => [b.code, addressOf(b.name)]));

  const block = (list: 'absent' | 'late', n: number, word: string) => {
    if (n === 0) return <p className="ov-none">{list === 'absent' ? 'Không ai vắng' : 'Không ai trễ'}</p>;
    const names = ask?.[list] ?? [];
    const title = `${n} người ${word}`;
    const open = () =>
      names.length
        ? onShow({ title, about: `${weekdayIn(date).replace(/^t/, 'T')} ${dm(date)}`, items: names.map((p) => ({ key: p.code, name: p.name, sub: street.get(p.branchCode) ?? p.branchCode, value: list === 'late' ? `${p.lateMin} phút` : undefined, staffId: p.staffId })) })
        : go('attendance', `list=${list}`);
    return (
      <div>
        <button type="button" className="hg-b ov-list" onClick={open}>
          <i className="hg-key" style={{ background: STATUS_COLOR[list] }} />
          {title}
          <Arrow />
        </button>
        <ul className="ov-names">
          {names.slice(0, MOST).map((p) => (
            <li key={p.staffId}>
              <div>
                {phone ? p.name : <StaffLink id={p.staffId}>{p.name}</StaffLink>}
                {list === 'late' && <span> {p.lateMin} phút</span>}
              </div>
              <small>{street.get(p.branchCode) ?? p.branchCode}</small>
            </li>
          ))}
          {names.length > MOST && <li className="more">và {names.length - MOST} người khác</li>}
        </ul>
      </div>
    );
  };

  return (
    <section className="hg-panel ov-people">
      <div>
        <p className="hg-lb">
          Đi làm {weekdayIn(date)} {dm(date)}
        </p>
        <div className="hg-n hg-big">
          {Math.round(t.present * k)}
          <small>/ {t.total} người</small>
        </div>
        {t.off > 0 && <p className="hg-lb">{t.off} người nghỉ theo bảng công</p>}
        {t.notSent > 0 && <p className="hg-lb">{t.notSent} chi nhánh chưa gửi, chưa tính vào đây</p>}
        <button type="button" className="hg-b hg-lk ov-more" onClick={() => go('attendance')}>
          Xem chấm công
        </button>
      </div>
      {block('absent', t.absent, 'vắng')}
      {block('late', t.late, 'trễ')}
    </section>
  );
}
