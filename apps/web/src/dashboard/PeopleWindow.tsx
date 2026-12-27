// The window in the middle with the people of one branch, or of everybody, on the day of the page: one line each. A name opens the days of that person.
import { Alert, Modal } from 'antd';
import dayjs from 'dayjs';
import { go } from '../App';
import { GhostRows } from '../look/Waiting';
import { ONLY_LOOK } from '../overview/ItemsWindow';
import { weekday } from '../sales/view';
import { StaffLink } from '../search/staffLink';
import { addressOf } from '../text';
import type { BranchDay } from './attendanceDay';
import { groupOf, whyNoNumbers } from './BranchDayBoard';
import { dayTotals } from './DayPanel';
import { dayOf, filterPeople, filtersFor, troubleFirst, type PeopleFilter, type Person } from './dayLists';

/** `branch` null = every branch of the page. */
export type Listed = { branch: BranchDay | null; filter: PeopleFilter };
type Props = {
  of: Listed | null;
  date: string;
  branches: BranchDay[]; // of the page
  /** "Tất cả chi nhánh", or the brand. */
  everybody: string;
  people: Person[] | null; // null = still on their way
  onFilter: (f: PeopleFilter) => void;
  onClose: () => void;
};

export function PeopleWindow({ of, date, branches, everybody, people, onFilter, onClose }: Props) {
  const [branch, filter] = [of?.branch ?? null, of?.filter ?? 'all'];
  const street = new Map(branches.map((b) => [b.code, addressOf(b.name)]));
  const mine = people && people.filter((p) => (branch ? p.branchCode === branch.code : street.has(p.branchCode)));
  const shown = mine && troubleFirst(filterPeople(mine, filter));
  const t = dayTotals(branch ? [branch] : branches);
  const why = branch && [0, 5].includes(groupOf(branch)) ? whyNoNumbers(branch) : null;
  return (
    <Modal open={of !== null} title={branch ? addressOf(branch.name) : everybody} footer={null} onCancel={onClose} mask={ONLY_LOOK} width={560} destroyOnHidden className="cc-win">
      <p className="hg-lb">
        {weekday(date)} {dayjs(date).format('DD/MM/YYYY')}
        {mine && !why && `, đi làm ${t.present}/${t.total} người`}
      </p>
      {why && (
        <Alert
          type={branch!.closedPunchStaff > 0 || groupOf(branch!) === 0 ? 'warning' : 'info'}
          showIcon
          title={why}
          description={branch!.sourceStatus === 'closed' && branch!.closedPunchStaff > 0 ? 'Những người này không được tính. Nếu chi nhánh thật ra có mở cửa, hãy sửa trong Lịch nghỉ chi nhánh.' : undefined}
          action={branch!.sourceStatus === 'closed' ? <button type="button" className="hg-b hg-lk" onClick={() => go('closures')}>Xem lịch nghỉ</button> : undefined}
        />
      )}
      {!shown && <GhostRows n={8} d={57} />}
      {mine && shown && (
        <>
          <Filters list={filtersFor(mine, filter)} chosen={filter} onFilter={onFilter} />
          {shown.length === 0 && !why && <p className="cc-none">Không có ai.</p>}
          <ul className="cc-p">
            {shown.map((p) => {
              const { times, what } = dayOf(p);
              const line = branch ? times : `${street.get(p.branchCode)}, ${times}`;
              return (
                <li key={p.staffId}>
                  <div>
                    <StaffLink id={p.staffId}>{p.name}</StaffLink>
                    <small>{line[0].toUpperCase() + line.slice(1)}</small>
                  </div>
                  <span className={`st ${p.status}`}>{what.map((w) => <span key={w}>{w}</span>)}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
}

/** Not a Seg: up to seven choices must wrap on a phone. */
function Filters({ list, chosen, onFilter }: { list: ReturnType<typeof filtersFor>; chosen: PeopleFilter; onFilter: (f: PeopleFilter) => void }) {
  if (list.length === 0) return null;
  return (
    <div className="cc-filters" role="group" aria-label="Chỉ xem">
      {list.map((f) => (
        <button key={f.key} type="button" aria-pressed={f.key === chosen} onClick={() => onFilter(f.key)}>
          {f.label} <span className="hg-n">{f.count}</span>
        </button>
      ))}
    </div>
  );
}
