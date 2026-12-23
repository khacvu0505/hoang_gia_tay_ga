// The branch list and this month's revenue, for Kinh doanh, Tổng quan and Chỉ tiêu KPI: one source, so they never disagree.
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { type BranchDaySales, brandOf, type SalesBranch } from './sales';

/** `lastDate`: the newest day that is over and has approved money; null = nothing approved yet. `earlier`: the 28 days before that month. `waiting`: every line not approved yet. */
type Answer = { lastDate: string | null; days: BranchDaySales[]; earlier: BranchDaySales[]; waiting: { lines: number; money: number } };
const NOTHING: Answer = { lastDate: null, days: [], earlier: [], waiting: { lines: 0, money: 0 } };

export function useSales() {
  const [data, setData] = useState<(Answer & { branches: SalesBranch[] }) | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    Promise.all([api<{ code: string; name: string }[]>('/branches'), api<Answer>('/sales/days')])
      .then(([br, sales]) => !stale && setData({ ...sales, branches: br.map((b) => ({ code: b.code, name: b.name, brand: brandOf(b.name) })) }))
      .catch((e: Error) => !stale && setErr(e.message));
    return () => {
      stale = true;
    };
  }, []);

  const brands = useMemo(() => [...new Set((data?.branches ?? []).map((b) => b.brand))], [data]);
  /** Rows without a photo were loaded as sample data: the pages must say so. */
  const sample = useMemo(() => (data?.days ?? []).some((d) => d.sample), [data]);
  return { ...(data ?? NOTHING), branches: data?.branches ?? null, brands, sample, err };
}
