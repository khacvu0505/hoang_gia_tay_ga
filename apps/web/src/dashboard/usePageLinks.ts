// Links into Chấm công: ?date= (after an upload), ?list= (numbers on Tổng quan), ?branch= (search; waits until the branches are in), ?month= (the report of that month).
import { useEffect, useRef } from 'react';
import type { BranchDay } from './attendanceDay';
import { readAttendanceLink, type AttendanceLink } from './dayLists';

/** `ready`: the page knows its first and last day. `follow` gets each link once; the address is clean after it, so a refresh does not open it again. */
export function usePageLinks(ready: boolean, branches: BranchDay[], follow: (link: AttendanceLink, branch?: BranchDay) => void) {
  const now = useRef(follow);
  now.current = follow;
  useEffect(() => {
    const read = () => {
      const link = readAttendanceLink(window.location.hash);
      if (!ready || Object.keys(link).length === 0) return;
      const branch = link.branchId ? branches.find((b) => b.branchId === link.branchId) : undefined;
      if (link.branchId && !branch) return;
      now.current(link, branch);
      history.replaceState(null, '', '#/attendance');
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [ready, branches]);
}
