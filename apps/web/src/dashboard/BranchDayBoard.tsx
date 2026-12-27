// "Theo chi nhánh" of Chấm công: a row per branch with how many came and the names of who is absent or late. The quiet branches are folded away:
// 22 rows are long (user, 27/12). A row opens its people; a name opens the days of that person.
import { useState } from 'react';
import { brandOf } from '../sales/sales';
import { StaffLink } from '../search/staffLink';
import { addressOf } from '../text';
import type { BranchDay } from './attendanceDay';
import { problemsFirst, type Person } from './dayLists';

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

/** In place of the numbers of a branch that is not counted. */
export function whyNoNumbers(b: BranchDay): string {
  if (b.sourceStatus === 'closed') return `Nghỉ: ${b.closedReason ?? ''}${b.closedPunchStaff > 0 ? `, có ${b.closedPunchStaff} người vẫn chấm công` : ''}`;
  if (b.staffTotal === 0) return b.off > 0 ? `Cả ${b.off} người nghỉ theo bảng công` : 'Chưa có nhân viên';
  return `Chưa có số liệu${b.present ? `, chỉ biết ${b.present} người có đi làm` : ''}`;
}

type Props = { branches: BranchDay[]; people: Person[]; onOpen: (b: BranchDay) => void };

export function BranchDayBoard({ branches, people, onOpen }: Props) {
  const [all, setAll] = useState(false);
  const rows = boardRows(branches);
  const quiet = rows.filter((b) => rankOf(b) >= 2);
  const folds = quiet.length > 0 && quiet.length < rows.length;
  const { absent, late } = toAsk(branches, people);

  return (
    <>
      <table className="cc-t">
        <thead>
          <tr>
            <th scope="col">Chi nhánh</th>
            <th scope="col">Đi làm</th>
            <th scope="col">Vắng</th>
            <th scope="col">Trễ</th>
          </tr>
        </thead>
        <tbody>
          {(folds && !all ? rows.filter((b) => rankOf(b) < 2) : rows).map((b) => (
            <Row key={b.branchId} branch={b} absent={absent.filter((p) => p.branchCode === b.code)} late={late.filter((p) => p.branchCode === b.code)} onOpen={onOpen} />
          ))}
        </tbody>
      </table>
      {folds && (
        <button type="button" className="hg-b cc-more" aria-expanded={all} onClick={() => setAll(!all)}>
          <span>{quiet.length} chi nhánh {quiet.some((b) => groupOf(b) === 5) ? 'còn lại' : 'đủ người, không ai trễ'}</span>
          <span className="hg-lk">{all ? 'Thu gọn' : 'Xem'}</span>
        </button>
      )}
    </>
  );
}

function Row({ branch: b, absent, late, onOpen }: { branch: BranchDay; absent: Person[]; late: Person[]; onOpen: (b: BranchDay) => void }) {
  const g = groupOf(b);
  return (
    <tr data-code={b.code} className={g < 3 ? 'ask' : undefined} onClick={() => onOpen(b)}>
      <td>
        <button type="button" className="hg-b nm" title={`${b.code}, ${b.name}`}>
          {addressOf(b.name)}
          <span className="hg-sr">, {b.code}, {brandOf(b.name)}</span>
        </button>
      </td>
      {g === 0 || g === 5 ? (
        <td colSpan={3} className="why">{whyNoNumbers(b)}</td>
      ) : (
        <>
          <td className="hg-n">{b.present}/{b.staffTotal}</td>
          <td>{absent.map((p) => <Name key={p.staffId} person={p} word="vắng" />)}</td>
          <td>{late.map((p) => <Name key={p.staffId} person={p} word="trễ" minutes />)}</td>
        </>
      )}
    </tr>
  );
}

/** The word is for a phone: there the columns are gone. */
const Name = ({ person: p, word, minutes }: { person: Person; word: string; minutes?: boolean }) => (
  <div className="who">
    <StaffLink id={p.staffId}>{p.name}</StaffLink>
    <span>
      <i>{word}</i>
      {minutes && <><b className="hg-n">{p.lateMin}</b> phút</>}
    </span>
  </div>
);
