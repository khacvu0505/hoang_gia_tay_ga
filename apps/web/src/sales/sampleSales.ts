// SAMPLE sales numbers for the "Kinh doanh" sketch page. Not real: made here from a seed, so the page
// shows the same numbers on every load. Later the real numbers come from the branches' sổ thu (daily totals per branch,
// see plans/2026-12-22-ledger-photos-to-customers.md), and this file goes away.
import dayjs from 'dayjs';

export type SalesBranch = { code: string; name: string; brand: string };
export type BranchDaySales = { date: string; code: string; revenue: number; invoices: number };
export type BranchMonth = SalesBranch & {
  revenueDay: number;
  revenueMonth: number;
  invoicesMonth: number;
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

/** `dayFraction`: how much of `date` has passed (1 = the whole day; today at 14:00 with shops open 8–20 → 0,5). */
export function kpiOutlook(revenueMonth: number, target: number, date: string, dayFraction = 1): KpiOutlook {
  const d = dayjs(date);
  const days = d.daysInMonth();
  const passed = d.date() - 1 + dayFraction;
  const remaining = Math.max(0, target - revenueMonth);
  const daysLeft = days - passed; // can be fractional when today is not over: 11,5 days
  const forecast = passed > 0 ? (revenueMonth / passed) * days : 0;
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

/** Per branch: a base daily revenue (8–16 tr), an average invoice (250–450k) and a monthly target near its pace. */
function profile(code: string) {
  const r = random(hash(code));
  const base = 8_000_000 + r() * 8_000_000;
  const ticket = 250_000 + r() * 200_000;
  const target = round(base * 31 * (0.95 + r() * 0.2), 10_000_000);
  return { base, ticket, target };
}

/**
 * The made-up monthly target for a branch, used until someone sets one on "Chỉ tiêu KPI". It follows the number of
 * days in `month` ("YYYY-MM"): a 31-day month is the base, February gets less. No month → the 31-day base.
 */
/** The made-up monthly target for a 31-day month (what "Đưa về số gợi ý" goes back to). */
export const suggestedTarget = (code: string) => profile(code).target;

export function defaultTarget(code: string, month?: string): number {
  const base = profile(code).target;
  const days = month ? dayjs(`${month}-01`).daysInMonth() : 31;
  return days === 31 ? base : round((base * days) / 31, 10_000_000);
}

/** Every day of the month of `lastDate`, from the 1st to `lastDate`, for every branch. Weekends sell a bit more. */
/** `lastDayFraction` < 1 makes the last day partial (today so far): revenue and invoices × that share. */
export function sampleDays(branches: SalesBranch[], lastDate: string, lastDayFraction = 1): BranchDaySales[] {
  const end = dayjs(lastDate);
  const out: BranchDaySales[] = [];
  for (let d = end.startOf('month'); !d.isAfter(end, 'day'); d = d.add(1, 'day')) {
    const date = d.format('YYYY-MM-DD');
    for (const b of branches) {
      const p = profile(b.code);
      const r = random(hash(`${b.code}|${date}`));
      const weekend = d.day() === 0 || d.day() === 6 ? 1.15 : 1;
      const full = round(p.base * weekend * (0.75 + r() * 0.5), 10_000);
      const share = d.isSame(end, 'day') ? lastDayFraction : 1;
      const revenue = round(full * share, 10_000);
      out.push({ date, code: b.code, revenue, invoices: share < 1 ? Math.round((full / p.ticket) * share) : Math.max(1, Math.round(full / p.ticket)) });
    }
  }
  return out;
}

/** Where the month should be by `date` if sales were even: day 19 of 31 → 0.61; today half over → 19,5/31. */
export const paceOn = (date: string, dayFraction = 1) => (dayjs(date).date() - 1 + dayFraction) / dayjs(date).daysInMonth();

/** First month the sketch has sales for; the KPI defaults ("Mặc định") belong to it and never move. */
export const SALES_FIRST_MONTH = '2026-12';

/** Opening hours assumed for the sketch (to confirm with the client). */
export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 20;

/** Share of today's opening hours that has passed at `now`: 0 before opening, 1 after closing. */
export function openFraction(now: dayjs.Dayjs): number {
  const h = now.hour() + now.minute() / 60;
  return Math.min(1, Math.max(0, (h - OPEN_HOUR) / (CLOSE_HOUR - OPEN_HOUR)));
}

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
  dayFraction = 1,
): BranchMonth[] {
  const pace = paceOn(date, dayFraction);
  return branches.map((b) => {
    const mine = days.filter((d) => d.code === b.code && d.date <= date);
    const revenueMonth = mine.reduce((a, d) => a + d.revenue, 0);
    const target = targets[b.code] ?? defaultTarget(b.code, date.slice(0, 7));
    const reached = revenueMonth / target;
    return {
      ...b,
      revenueDay: mine.find((d) => d.date === date)?.revenue ?? 0,
      revenueMonth,
      invoicesMonth: mine.reduce((a, d) => a + d.invoices, 0),
      target,
      reached,
      status: paceStatus(reached, pace),
      ...kpiOutlook(revenueMonth, target, date, dayFraction),
    };
  });
}

/** Company totals per day, split by brand (for the chart). */
export function dailyByBrand(branches: SalesBranch[], days: BranchDaySales[]) {
  const brandOfCode = new Map(branches.map((b) => [b.code, b.brand]));
  const byDate = new Map<string, Record<string, number>>();
  for (const d of days) {
    const row = byDate.get(d.date) ?? {};
    const brand = brandOfCode.get(d.code) ?? '?';
    row[brand] = (row[brand] ?? 0) + d.revenue;
    byDate.set(d.date, row);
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
export function cumulative(days: BranchDaySales[], code: string, date: string, target: number, dayFraction = 1) {
  const n = dayjs(date).daysInMonth();
  let run = 0;
  return days
    .filter((d) => d.code === code && d.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      run += d.revenue;
      const day = dayjs(d.date).date() - (d.date === date ? 1 - dayFraction : 0);
      return { date: d.date, revenue: d.revenue, total: run, kpiLine: Math.round((target * day) / n) };
    });
}
