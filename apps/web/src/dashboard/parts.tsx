// Small pieces shared by Tổng quan (company) and Chấm công.
import { useEffect, useState } from 'react';
import { go } from '../App';
import { companyClosedReason, loadClosures, type Closure } from '../closures/closures';
import { StaffLink } from '../search/staffLink';
import type { Attention } from './attendanceDay';
import { attendanceNote } from './workdays';

/**
 * The line under the header: which days have no data when the newest attendance day is not today (grey).
 * Whole-company closures (Lịch nghỉ chi nhánh) are named instead: "…: cả công ty nghỉ (Tết)".
 */
export function AttendanceNoteLine({ lastDate }: { lastDate?: string | null }) {
  const [closures, setClosures] = useState<Closure[]>([]);
  useEffect(() => {
    let alive = true;
    // If this fails the line just keeps the plain wording.
    loadClosures().then((c) => alive && setClosures(c), () => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!lastDate) return null;
  // Real today in Vietnam, not the computer's own time zone.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const note = attendanceNote(lastDate, today, (d) => companyClosedReason(closures, d));
  if (!note) return null;
  return (
    <span>
      {note} <a onClick={() => go('upload')} style={{ whiteSpace: 'nowrap' }}>Nhập chấm công</a>
    </span>
  );
}

export function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}

/** What needs a look, most urgent first: the kind in a fixed column, then the sentence, then where to go. */
export function AttentionList({ items }: { items: Attention[] }) {
  if (items.length === 0) return <p className="hg-lb">Không có gì cần chú ý.</p>;
  return (
    <ul className="hg-att">
      {items.map((a) => (
        <li key={a.key}>
          <b>{a.tag}</b>
          <span>
            {a.staff && <StaffLink id={a.staff.id}>{a.staff.label}</StaffLink>}
            {a.text}
          </span>
          {(a.toErrors || a.open) && (
            <button type="button" className="hg-b hg-lk" onClick={a.open ?? (() => go('errors'))}>
              Xem
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
