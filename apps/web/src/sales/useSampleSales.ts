// Loads the real branch list, then builds the SAMPLE sales numbers from the 1st of this month up to the real today.
// Today is a partial day (share of opening hours passed), refreshed every 5 minutes. Sales do not follow the
// attendance date. Real sales (sổ thu photos) will arrive after the day ends, so "today so far" is sample-only.
import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { api } from '../api';
import { brandOf, openFraction, sampleDays, type SalesBranch } from './sampleSales';

export { SALES_FIRST_MONTH } from './sampleSales';

const REFRESH_MS = 5 * 60 * 1000;

export function useSampleSales() {
  const [branches, setBranches] = useState<SalesBranch[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => dayjs());

  useEffect(() => {
    let stale = false;
    api<{ code: string; name: string }[]>('/branches')
      .then((br) => !stale && setBranches(br.map((b) => ({ code: b.code, name: b.name, brand: brandOf(b.name) }))))
      .catch((e: Error) => !stale && setErr(e.message));
    const timer = setInterval(() => setNow(dayjs()), REFRESH_MS);
    return () => {
      stale = true;
      clearInterval(timer);
    };
  }, []);

  const lastDate = now.format('YYYY-MM-DD');
  // Rounded to 5 minutes so the numbers only move when the timer ticks, not on every render.
  const todayFraction = Math.round(openFraction(now) * 144) / 144;
  const days = useMemo(() => (branches ? sampleDays(branches, lastDate, todayFraction) : []), [branches, lastDate, todayFraction]);
  const brands = useMemo(() => [...new Set((branches ?? []).map((b) => b.brand))], [branches]);
  return { branches, lastDate, todayFraction, nowLabel: now.format('HH:mm'), days, brands, err };
}
