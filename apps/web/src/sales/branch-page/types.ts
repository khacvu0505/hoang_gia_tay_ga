import type { BranchMonthData, MonthsData } from '../branch';

/** What the page shows once there is a sổ thu. */
export type Shown = BranchMonthData & { from: string; to: string; lastDate: string };
export type ShownMonth = Shown & { month: string };
export type Months = { data: MonthsData | null; err: string | null };
