// What Chấm công asks for: the chosen day with its people, and the days of the chart. The old numbers stay until the new ones are here.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAttendanceVersion } from '../attendance';
import { type AttendanceDay, brandQuery, type DayRow, loadAttendanceDay } from './attendanceDay';
import type { Person } from './dayLists';

/** `date` and `brand`: what the numbers belong to, which may be the day chosen before. */
export type LoadedDay = AttendanceDay & { date: string; brand: string | null; people: Person[] };

export function useDay(date: string | null, brand: string | null): { got: LoadedDay | null; err: string | null } {
  const version = useAttendanceVersion(); // a day was changed in somebody's list
  const [got, setGot] = useState<LoadedDay | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!date) return;
    let stale = false;
    setErr(null); // of the day asked for before
    Promise.all([loadAttendanceDay(date, brand), api<Person[]>(`/dashboard/people?date=${date}`)])
      .then(([day, people]) => !stale && setGot({ ...day, date, brand, people }))
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true; // a newer date was picked; ignore this answer
    };
  }, [date, brand, version]);
  return { got, err };
}

export type LoadedRange = { rows: DayRow[]; from: string; to: string; brand: string | null };

export function useDayRows(from: string | null, to: string | null, brand: string | null): { got: LoadedRange | null; err: string | null } {
  const version = useAttendanceVersion();
  const [got, setGot] = useState<LoadedRange | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!from || !to) return;
    let stale = false;
    setErr(null);
    api<DayRow[]>(`/dashboard/days?from=${from}&to=${to}${brandQuery(brand)}`)
      .then((rows) => !stale && setGot({ rows, from, to, brand }))
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, [from, to, brand, version]);
  return { got, err };
}
