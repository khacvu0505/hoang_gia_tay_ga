// The calculations of Kinh doanh, Tổng quan and Chỉ tiêu KPI. The revenue comes from the approved sổ thu lines (GET /sales/days).
// Only the suggested KPI targets are still made up here, until the client gives theirs.
import dayjs from 'dayjs';

export type SalesBranch = { code: string; name: string; brand: string };
/** One row = the branch has a sổ thu page for that day; `waiting` = money on lines not approved yet. No row = no sổ thu. */
export type BranchDaySales = { date: string; code: string; revenue: number; visits: number; waiting: number; sample: boolean };
export type BranchMonth = SalesBranch & {
  /** The day chosen; null = no sổ thu for it. */
  revenueDay: number | null;
  waitingDay: number;
  revenueMonth: number;
  visitsMonth: number;
  /** Days from the 1st to the day chosen without a sổ thu: they count as 0, so the KPI reads too low. */
  missing: string[];
  target: number;
  /** Share of the monthly target reached, 0..1+. */
  reached: number;
  status: PaceStatus;
} & KpiOutlook;

/** What is left to do this month, and where the month ends if sales keep their average so far. */
export type KpiOutlook = {
  /** Target minus revenue so far; 0 once reached. */
  remaining: number;
  daysLeft: number;
  /** remaining ÷ days left; null on the last day (no day left to sell). */
  needPerDay: number | null;
  /** Revenue so far ÷ days passed × days in month. */
  forecast: number;
  /** forecast ÷ target. */
  forecastReached: number;
};

export function kpiOutlook(revenueMonth: number, target: number, date: string): KpiOutlook {
  const d = dayjs(date);
  const days = d.daysInMonth();
  const passed = d.date();
  const remaining = Math.max(0, target - revenueMonth);
  const daysLeft = days - passed;
  const forecast = (revenueMonth / passed) * days;
  return {
    remaining,
    daysLeft,
    needPerDay: daysLeft > 0 ? remaining / daysLeft : null,
    forecast,
    forecastReached: target > 0 ? forecast / target : 0,
  };
}
export type PaceStatus = 'ahead' | 'near' | 'behind';

/** Brand = the part of the branch name before " · " (e.g. "Nồi Tay Ga · 140 Lê Văn Sỹ"). */
export const brandOf = (name: string) => name.split(' · ')[0].trim();

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const round = (n: number, step: number) => Math.round(n / step) * step;

/**
 * The made-up monthly target for a 31-day month (what "Đưa về số gợi ý" goes back to), 250–570 tr per branch.
 * packages/seed/src/sales.ts makes the sample revenue from the same first number, so the two stay near each other.
 */
export function suggestedTarget(code: string): number {
  const r = random(hash(code));
  const base = 8_000_000 + r() * 8_000_000;
  r(); // not used any more; kept so the targets stay the same
  return round(base * 31 * (0.95 + r() * 0.2), 10_000_000);
}

/** The target until someone sets one. It follows the days in `month` ("YYYY-MM"): February gets less. No month → 31 days. */

export function defaultTarget(code: string, month?: string): number {
  const base = suggestedTarget(code);
  const days = month ? dayjs(`${month}-01`).daysInMonth() : 31;
  return days === 31 ? base : round((base * days) / 31, 10_000_000);
}

/** The 1st of the month up to and including `date`. */
export const daysUntil = (date: string): string[] => Array.from({ length: dayjs(date).date() }, (_, i) => `${date.slice(0, 8)}${String(i + 1).padStart(2, '0')}`);

/** Where the month should be at the end of `date` if sales were even: day 19 of 31 → 0.61. */
export const paceOn = (date: string) => dayjs(date).date() / dayjs(date).daysInMonth();

/** First month with sales; the KPI defaults ("Mặc định") belong to it and never move. */
export const SALES_FIRST_MONTH = '2026-12';

/** ahead: on or above pace · near: within 10% below pace · behind: further below. */
export function paceStatus(reached: number, pace: number): PaceStatus {
  // Compared as shown (one decimal): 63,5% vs 63,5% is on pace, else "Hơi chậm" next to two equal numbers looks wrong.
  if (Math.round(reached * 1000) >= Math.round(pace * 1000)) return 'ahead';
  return reached >= pace * 0.9 ? 'near' : 'behind';
}

/** `targets`: targets set on "Chỉ tiêu KPI" for this month, by branch code; others use the default. */
export function branchMonth(
  branches: SalesBranch[],
  days: BranchDaySales[],
  date: string,
  targets: Record<string, number> = {},
): BranchMonth[] {
  const pace = paceOn(date);
  const all = daysUntil(date);
  return branches.map((b) => {
    const mine = days.filter((d) => d.code === b.code && d.date <= date);
    const day = mine.find((d) => d.date === date);
    const has = new Set(mine.map((d) => d.date));
    const revenueMonth = mine.reduce((a, d) => a + d.revenue, 0);
    const target = targets[b.code] ?? defaultTarget(b.code, date.slice(0, 7));
    const reached = revenueMonth / target;
    return {
      ...b,
      revenueDay: day?.revenue ?? null,
      waitingDay: day?.waiting ?? 0,
      revenueMonth,
      visitsMonth: mine.reduce((a, d) => a + d.visits, 0),
      missing: all.filter((d) => !has.has(d)),
      target,
      reached,
      status: paceStatus(reached, pace),
      ...kpiOutlook(revenueMonth, target, date),
    };
  });
}

/** Company totals per day up to `date`, split by brand (for the chart). A day without any sổ thu is there too, as 0. */
export function dailyByBrand(branches: SalesBranch[], days: BranchDaySales[], date: string) {
  const brandOfCode = new Map(branches.map((b) => [b.code, b.brand]));
  const byDate = new Map<string, Record<string, number>>(daysUntil(date).map((d) => [d, {}]));
  for (const d of days) {
    const row = byDate.get(d.date);
    if (!row) continue;
    const brand = brandOfCode.get(d.code) ?? '?';
    row[brand] = (row[brand] ?? 0) + d.revenue;
  }
  return [...byDate.entries()].map(([date, v]) => ({ date, ...v })) as ({ date: string } & Record<string, number>)[];
}

/** The branches furthest behind KPI ("Chậm" only), worst first, at most `limit`: for "Cần chú ý" on Tổng quan. */
export function behindBranches(month: BranchMonth[], limit = 3): BranchMonth[] {
  return month
    .filter((m) => m.status === 'behind')
    .sort((a, b) => a.reached - b.reached)
    .slice(0, limit);
}

/** Percent with one decimal, Vietnamese comma: 0.6129 → "61,3%". Used where reached and pace sit close together. */
export const pct1 = (x: number) => `${(x * 100).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/**
 * Money for people: below 1 tỷ in millions with one decimal ("245,8 tr"); from 1 tỷ in tỷ with two decimals
 * ("5,23 tỷ"), because "5.229,4 tr" is easy to misread. Vietnamese separators. The threshold uses the rounded
 * value, so 999,96 tr shows as "1,00 tỷ", never "1.000 tr".
 */
export function money(vnd: number): string {
  if (Math.abs(vnd) >= 999_950_000) {
    return `${(vnd / 1_000_000_000).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} tỷ`;
  }
  return `${(vnd / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
}

/** The exact amount, for hover text: "5.229.350.000 đ". */
export const vndExact = (vnd: number) => `${Math.round(vnd).toLocaleString('vi-VN')} đ`;

/** Revenue added up day by day for one branch, with the even-pace KPI line (target × day ÷ days in month). */
export function cumulative(days: BranchDaySales[], code: string, date: string, target: number) {
  const n = dayjs(date).daysInMonth();
  const byDay = new Map(days.filter((d) => d.code === code).map((d) => [d.date, d.revenue]));
  let run = 0;
  return daysUntil(date).map((d, i) => {
    const revenue = byDay.get(d) ?? 0;
    run += revenue;
    return { date: d, revenue, total: run, kpiLine: Math.round((target * (i + 1)) / n) };
  });
}
