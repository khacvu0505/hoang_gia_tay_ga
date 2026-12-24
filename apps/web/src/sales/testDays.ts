// For tests only: one row per branch and day from the 1st, revenue different per branch and day.
import { type BranchDaySales, daysUntil, type SalesBranch } from './sales';

export const testDays = (branches: SalesBranch[], lastDate: string): BranchDaySales[] =>
  daysUntil(lastDate).flatMap((date, d) => branches.map((b, i) => ({ date, code: b.code, revenue: 8_000_000 + i * 1_000_000 + (d % 7) * 250_000, visits: 10 + i, waiting: 0, drafts: 0, sample: false })));
