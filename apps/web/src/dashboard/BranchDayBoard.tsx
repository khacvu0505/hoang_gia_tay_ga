// The branches of one day: how many came, are absent, are late; and beside them the names of who is absent or late. Left early
// and no check-out are in the panel on top and in the list of a branch. A branch opens its people; a person opens their days. Sizes follow the room of the block (look.css, .hg-bd).
import { useContext, useState } from 'react';
import { STATUS_COLOR } from '../charts/palette';
import { brandOf } from '../sales/sales';
import { OpenStaffCtx, StaffLink, StaffMonthCtx } from '../search/staffLink';
import { addressOf } from '../text';
import type { BranchDay } from './attendanceDay';
import { problemsFirst, type PeopleFilter, type Person } from './dayLists';

/** 0 sent nothing, 1 absent, 2 late, 3 left early or no time out, 4 all fine, 5 not counted (closed, or nobody was due). */
export const groupOf = (b: BranchDay) =>
  b.sourceStatus === 'closed' || b.staffTotal === 0 ? 5 : b.sourceStatus === 'missing' ? 0 : b.absent > 0 ? 1 : b.late > 0 ? 2 : b.early + b.missingOut > 0 ? 3 : 4;

const RANK = [0, 1, 1, 2, 2, 3]; // of a group: absent and late stand together, the most people first
const rankOf = (b: BranchDay) => RANK[groupOf(b)];

/** Not sent, then the most absent + late (absent first when equal), then the quiet ones, not counted last. */
export const boardRows = (branches: BranchDay[]) =>
  problemsFirst(branches).sort((a, b) => rankOf(a) - rankOf(b) || b.absent + b.late - (a.absent + a.late) || b.absent - a.absent);

/** The people behind the counts. A branch that sent nothing or is closed has no counts, so its people are left out here too. */
export function toAsk(branches: BranchDay[], people: Person[]): { absent: Person[]; late: Person[] } {
  const counted = new Set(branches.filter((b) => groupOf(b) !== 0 && groupOf(b) !== 5).map((b) => b.code));
  const mine = people.filter((p) => counted.has(p.branchCode));
  return { absent: mine.filter((p) => p.status === 'absent'), late: mine.filter((p) => p.status === 'late').sort((a, b) => b.lateMin - a.lateMin) };
}

const MOST = 12; // names in one list; a button opens the rest

function whyNoNumbers(b: BranchDay): string {
  if (b.sourceStatus === 'closed') return `Nghỉ: ${b.closedReason ?? ''}${b.closedPunchStaff > 0 ? `, có ${b.closedPunchStaff} người vẫn chấm công` : ''}`;
  if (b.staffTotal === 0) return b.off > 0 ? `Cả ${b.off} người nghỉ theo bảng công` : 'Chưa có nhân viên';
  return `Chưa có số liệu${b.present ? `, chỉ biết ${b.present} người có đi làm` : ''}`;
}

type Props = { branches: BranchDay[]; people: Person[]; onOpen: (b: BranchDay) => void; onList: (f: PeopleFilter) => void };

export function BranchDayBoard({ branches, people, onOpen, onList }: Props) {
  const [all, setAll] = useState(false); // the quiet branches are folded away: 22 rows are long (user, 27/12)
  const rows = boardRows(branches);
  const quiet = rows.filter((b) => rankOf(b) >= 2);
  const folds = quiet.length > 0 && quiet.length < rows.length;
  const { absent, late } = toAsk(branches, people);
  const address = new Map(branches.map((b) => [b.code, addressOf(b.name)]));

  return (
    <section className="hg-bd">
      <div className="in">
        <div>
          <h2>
            <b className="hg-n">{rows.length}</b> chi nhánh
          </h2>
          <table>
            <thead>
              <tr>
                <th scope="col"><span className="hg-sr">Chi nhánh</span></th>
                <th scope="col">Đi làm</th>
                <th scope="col">Vắng</th>
                <th scope="col">Trễ</th>
              </tr>
            </thead>
            <tbody className={all ? 'all' : undefined}>
              {rows.map((b) => (
                <Row key={b.branchId} branch={b} folded={folds && rankOf(b) >= 2} onOpen={onOpen} />
              ))}
            </tbody>
          </table>
          {folds && (
            <button type="button" className="hg-b more" aria-expanded={all} onClick={() => setAll(!all)}>
              <span>{quiet.length} chi nhánh {quiet.some((b) => groupOf(b) === 5) ? 'còn lại' : 'không ai vắng, trễ'}</span>
              <span className="hg-lk">{all ? 'Thu gọn' : 'Xem'}</span>
            </button>
          )}
        </div>
        <div>
          <Names people={absent} color={STATUS_COLOR.absent} word="vắng" address={address} onAll={() => onList('absent')} />
          <Names people={late} color={STATUS_COLOR.late} word="trễ" address={address} onAll={() => onList('late')} minutes />
        </div>
      </div>
    </section>
  );
}

function Row({ branch: b, folded, onOpen }: { branch: BranchDay; folded: boolean; onOpen: (b: BranchDay) => void }) {
  const g = groupOf(b);
  const counted = g !== 0 && g !== 5;
  return (
    <tr data-code={b.code} className={[g < 3 ? 'ask' : '', folded ? 'fold' : ''].join(' ').trim() || undefined} onClick={() => onOpen(b)}>
      <td>
        <button type="button" className="hg-b nm" title={`${b.code}, ${b.name}`}>
          {addressOf(b.name)}
          <span className="hg-sr">, {b.code}, {brandOf(b.name)}</span>
        </button>
      </td>
      {counted ? (
        <>
          <td>{b.present}/{b.staffTotal}</td>
          <Count n={b.absent} kind="absent" />
          <Count n={b.late} kind="late" />
        </>
      ) : (
        <td colSpan={3} className="why">{whyNoNumbers(b)}</td>
      )}
    </tr>
  );
}

/** The number in the colour of the strip on top. Nobody = an empty cell to the eye; a screen reader still says 0. */
const Count = ({ n, kind }: { n: number; kind: 'absent' | 'late' }) => <td>{n > 0 ? <b className={kind}>{n}</b> : <span className="hg-sr">0</span>}</td>;

type NamesProps = { people: Person[]; color: string; word: string; address: Map<string, string>; onAll: () => void; /** say how late */ minutes?: boolean };

function Names({ people, color, word, address, onAll, minutes }: NamesProps) {
  const open = useContext(OpenStaffCtx);
  const month = useContext(StaffMonthCtx);
  return (
    <div className={minutes ? 'names late' : 'names'}>
      <h2>
        <i className="hg-key" style={{ background: color }} />
        {people.length > 0 ? <><b className="hg-n">{people.length}</b> người {word}</> : `Không ai ${word}`}
      </h2>
      <ul>
        {people.slice(0, MOST).map((p) => (
          <li key={p.staffId} onClick={() => open(p.staffId, month)}>
            <StaffLink id={p.staffId}>{p.name}</StaffLink>
            <span className="b">{address.get(p.branchCode)}</span>
            {minutes && <span className="m"><b>{p.lateMin}</b> phút</span>}
          </li>
        ))}
      </ul>
      {people.length > MOST && (
        <button type="button" className="hg-b hg-lk rest" onClick={onAll}>
          Xem đủ {people.length} người {word}
        </button>
      )}
    </div>
  );
}
