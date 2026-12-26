// The branches of one day in groups, the ones that need a call on top, with the names of the people to ask about.
// Branches where nothing happened share one line at the end.
import { useState, type RefObject } from 'react';
import { STATUS_COLOR } from '../charts/palette';
import { BrandDot } from '../look/Look';
import { brandOf } from '../sales/sales';
import { StaffLink } from '../search/staffLink';
import type { BranchDay } from './attendanceDay';
import { problemsFirst, type Person } from './dayLists';

const GROUPS = ['Chưa gửi dữ liệu', 'Có người vắng', 'Có người trễ', 'Về sớm hoặc thiếu giờ ra', 'Đủ người, đúng giờ', 'Không tính ngày này'];
const FINE = 4;
const NOT_COUNTED = 5;
const NAMES = 3; // in one cell; the rest is a number, the row opens the whole list
export const groupOf = (b: BranchDay) =>
  b.sourceStatus === 'closed' || b.staffTotal === 0 ? NOT_COUNTED : b.sourceStatus === 'missing' ? 0 : b.absent > 0 ? 1 : b.late > 0 ? 2 : b.early + b.missingOut > 0 ? 3 : FINE;

/** The street part of "Nồi Tay Ga · 222 Bình Long". */
const short = (b: BranchDay) => b.name.split(' · ').at(-1)!;
const left = (p: Person) => [p.earlyMin > 0 ? `sớm ${p.earlyMin} phút` : '', p.missingOut ? 'thiếu giờ ra' : ''].filter(Boolean).join(', ');

type Props = { branches: BranchDay[]; people: Person[]; title: string; brands: string[]; head: RefObject<HTMLHeadingElement | null>; onOpen: (b: BranchDay) => void };

export function BranchDayTable({ branches, people, title, brands, head, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const groups = GROUPS.map((name, g) => ({ name, g, rows: problemsFirst(branches).filter((b) => groupOf(b) === g) })).filter((x) => x.rows.length > 0);
  const row = (b: BranchDay) => <Row key={b.branchId} branch={b} people={people.filter((p) => p.branchCode === b.code)} brands={brands} onOpen={onOpen} />;
  return (
    <section className="hg-tb">
      <h2 className="hg-h" ref={head} tabIndex={-1} style={{ scrollMarginTop: 16 }}>
        {title}
      </h2>
      <table className="hg-t hg-who">
        <thead>
          <tr>
            <th>Chi nhánh</th>
            <th className="r">Có mặt</th>
            <th>Vắng</th>
            <th>Trễ</th>
            <th>Về sớm, thiếu giờ ra</th>
            <th>
              <span className="hg-sr">Mở</span>
            </th>
          </tr>
        </thead>
        {groups.map(({ name, g, rows }, i) =>
          g === FINE && rows.length > 1 ? (
            <tbody key={name}>
              <tr className="fold">
                <td colSpan={6}>
                  <button type="button" className="hg-b" aria-expanded={open} onClick={() => setOpen(!open)}>
                    <b>{name}</b>
                    <span>
                      {rows.length} chi nhánh{!open && `: ${rows.map(short).join(', ')}`}
                    </span>
                    <em>{open ? 'Thu gọn' : 'Xem'}</em>
                  </button>
                </td>
              </tr>
              {open && rows.map(row)}
            </tbody>
          ) : (
            <tbody key={name}>
              <tr className={i === 0 ? 'gr g0' : 'gr'}>
                <td colSpan={6}>
                  <b>{name}</b>
                  <span>{rows.length} chi nhánh</span>
                </td>
              </tr>
              {rows.map(row)}
            </tbody>
          ),
        )}
      </table>
    </section>
  );
}

function Row({ branch: b, people, brands, onOpen }: { branch: BranchDay; people: Person[]; brands: string[]; onOpen: (b: BranchDay) => void }) {
  const g = groupOf(b);
  return (
    <tr data-code={b.code} className="rw" onClick={() => onOpen(b)}>
      <td>
        <button type="button" className="hg-b hg-nm">
          <BrandDot brand={brandOf(b.name)} brands={brands} />
          <b>{short(b)}</b>
          <i>{b.code}</i>
          <i className="br">{brandOf(b.name)}</i>
        </button>
      </td>
      {g === 0 || g === NOT_COUNTED ? (
        <td className="p z" colSpan={4}>
          {g === 0 ? `Chưa có số liệu${b.present ? `, chỉ biết ${b.present} người có đi làm` : ''}` : b.sourceStatus === 'closed' ? `Nghỉ: ${b.closedReason ?? ''}${b.closedPunchStaff > 0 ? `, có ${b.closedPunchStaff} người vẫn chấm công` : ''}` : b.off > 0 ? `Cả ${b.off} người nghỉ theo bảng công` : 'Chưa có nhân viên'}
        </td>
      ) : (
        <>
          <td className="hg-n r">
            {b.present}/{b.staffTotal}
          </td>
          <Names people={people.filter((p) => p.status === 'absent')} color={STATUS_COLOR.absent} phone="vắng" />
          <Names people={people.filter((p) => p.status === 'late')} color={STATUS_COLOR.late} phone="trễ" note={(p) => `${p.lateMin} phút`} />
          <Names people={people.filter(left)} color={STATUS_COLOR.on_time} note={left} />
        </>
      )}
      <td className="go">
        <svg className="hg-go" viewBox="0 0 24 24" aria-hidden>
          <path d="M9 6l6 6-6 6" />
        </svg>
      </td>
    </tr>
  );
}

/** `phone`: the word the column title says on a wide screen; a phone has no column titles. */
function Names({ people, color, phone, note }: { people: Person[]; color: string; phone?: string; note?: (p: Person) => string }) {
  return (
    <td className="p">
      {people.slice(0, NAMES).map((p) => (
        <div key={p.staffId}>
          <i className="hg-key" style={{ background: color }} />
          <StaffLink id={p.staffId}>{p.name}</StaffLink>
          <span className={note ? 'm' : 'm only-phone'}>
            {phone && <span className="only-phone">{phone} </span>}
            {note?.(p)}
          </span>
        </div>
      ))}
      {people.length > NAMES && (
        <div className="m">
          và {people.length - NAMES} người nữa<span className="only-phone"> {phone}</span>
        </div>
      )}
    </td>
  );
}
