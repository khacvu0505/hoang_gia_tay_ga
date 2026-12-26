// A day of somebody was changed in the list of days, which lies above the pages: they load their numbers again.
import { useEffect, useState } from 'react';

const EVENT = 'hg:attendance';
export const attendanceChanged = () => window.dispatchEvent(new Event(EVENT));

/** Goes up with every change; put it with what a page loads again for. */
export function useAttendanceVersion(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const on = () => setN((x) => x + 1);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return n;
}
