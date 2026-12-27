// "So với trước đây" of one branch: the same list as on Kinh doanh, with the same month last year added.
import { BeforeList } from '../BeforeList';
import { type Past, pastOf } from '../before';
import { compareLines, useCompare } from '../compare';
import type { SalesBranch } from '../sales';
import type { ShownMonth } from './types';

export function BranchPast({ branch, data }: { branch: SalesBranch; data: ShownMonth }) {
  const newest = data.month === data.lastDate.slice(0, 7);
  const others = useCompare(newest ? data.to : null);
  const [before, lastYear] = compareLines(data.compare);
  const name = newest ? 'Tháng này' : 'Tháng đang xem';
  const month: Past[] = [
    { key: 'month', name, than: newest ? 'cùng kỳ tháng trước' : 'tháng trước đó', short: newest ? 'tháng trước' : 'tháng trước đó', line: before },
    { key: 'last-year', name: `${name} với năm trước`, than: 'cùng tháng năm trước', short: 'cùng tháng năm trước', line: lastYear },
  ];
  const five = others.periods && pastOf(others.periods, new Set([branch.code]));
  const pick = (keys: string[]) => (five ?? []).filter((p) => keys.includes(p.key));
  const rows = newest && !five && !others.err ? null : [...pick(['days3', 'days7']), ...month, ...pick(['quarter', 'year'])];
  return <BeforeList rows={rows} err={others.err} old={newest && others.loading && five !== null} />;
}
