import { describe, expect, it } from 'vitest';
import { money, vndExact, openFraction, behindBranches, branchMonth, brandOf, cumulative, dailyByBrand, kpiOutlook, paceOn, paceStatus, sampleDays, type SalesBranch } from './sampleSales';

const branches: SalesBranch[] = [
  'Tay Ga Hoàng Gia · 394 Nguyễn Chí Thanh',
  'Nồi Tay Ga · 140 Lê Văn Sỹ',
  'Sài Gòn Tay Ga · 75 Ký Con',
].map((name, i) => ({ code: `CN0${i + 1}`, name, brand: brandOf(name) }));

describe('sample sales', () => {
  it('same numbers on every run; one row per branch per day from the 1st', () => {
    const a = sampleDays(branches, '2026-12-19');
    expect(a).toEqual(sampleDays(branches, '2026-12-19'));
    expect(a).toHaveLength(3 * 19);
    expect(a[0].date).toBe('2026-12-01');
    expect(a.every((d) => d.revenue > 0 && d.invoices > 0)).toBe(true);
  });

  it('brand is the name before " · "', () => {
    expect(branches.map((b) => b.brand)).toEqual(['Tay Ga Hoàng Gia', 'Nồi Tay Ga', 'Sài Gòn Tay Ga']);
  });

  it('month totals add up, and brand totals equal the company total per day', () => {
    const days = sampleDays(branches, '2026-12-19');
    const m = branchMonth(branches, days, '2026-12-19');
    expect(m.reduce((a, b) => a + b.revenueMonth, 0)).toBe(days.reduce((a, d) => a + d.revenue, 0));
    for (const row of dailyByBrand(branches, days)) {
      const total = days.filter((d) => d.date === row.date).reduce((a, d) => a + d.revenue, 0);
      expect(Object.entries(row).filter(([k]) => k !== 'date').reduce((a, [, v]) => a + (v as number), 0)).toBe(total);
    }
    // A day before the end: the month total only counts up to that day.
    const earlier = branchMonth(branches, days, '2026-12-10');
    expect(earlier[0].revenueMonth).toBeLessThan(m[0].revenueMonth);
  });

  it('pace and status', () => {
    expect(paceOn('2026-12-19')).toBeCloseTo(19 / 31);
    expect(paceStatus(0.62, 0.61)).toBe('ahead');
    expect(paceStatus(0.6346, 0.6354)).toBe('ahead'); // both show 63,5%
    expect(paceStatus(0.6344, 0.6354)).toBe('near'); // 63,4% vs 63,5%
    expect(paceStatus(0.56, 0.61)).toBe('near'); // within 10% below pace
    expect(paceStatus(0.5, 0.61)).toBe('behind');
  });
});

describe('KPI outlook', () => {
  it('19/12, 190 tr of 310 tr: 120 tr left over 12 days; month ends at 310 tr if the pace holds', () => {
    const o = kpiOutlook(190_000_000, 310_000_000, '2026-12-19');
    expect(o.remaining).toBe(120_000_000);
    expect(o.daysLeft).toBe(12);
    expect(o.needPerDay).toBe(10_000_000);
    expect(o.forecast).toBe(310_000_000); // 10 tr/day × 31
    expect(o.forecastReached).toBe(1);
  });

  it('already reached → nothing left; last day → no "per day"', () => {
    expect(kpiOutlook(400, 300, '2026-12-10').remaining).toBe(0);
    expect(kpiOutlook(100, 300, '2026-12-31').needPerDay).toBeNull();
  });

  it('cumulative line ends at the month total; the KPI line is the even pace', () => {
    const days = sampleDays(branches, '2026-12-19');
    const m = branchMonth(branches, days, '2026-12-19')[0];
    const c = cumulative(days, m.code, '2026-12-19', m.target);
    expect(c).toHaveLength(19);
    expect(c.at(-1)!.total).toBe(m.revenueMonth);
    expect(c.at(-1)!.kpiLine).toBe(Math.round((m.target * 19) / 31));
  });
});

describe('behind branches', () => {
  it('only "behind", worst first, capped', () => {
    const row = (code: string, reached: number, status: 'ahead' | 'near' | 'behind') =>
      ({ code, reached, status }) as Parameters<typeof behindBranches>[0][number];
    const got = behindBranches([row('A', 0.5, 'behind'), row('B', 0.6, 'ahead'), row('C', 0.4, 'behind'), row('D', 0.45, 'behind'), row('E', 0.52, 'behind')], 3);
    expect(got.map((r) => r.code)).toEqual(['C', 'D', 'A']);
  });
});

describe('money', () => {
  it('tr below 1 tỷ, tỷ with 2 decimals from 1 tỷ, exact amount for hover', () => {
    expect(money(245_800_000)).toBe('245,8 tr');
    expect(money(280_000_000)).toBe('280 tr');
    expect(money(999_940_000)).toBe('999,9 tr');
    expect(money(999_960_000)).toBe('1,00 tỷ'); // never "1.000 tr"
    expect(money(5_229_350_000)).toBe('5,23 tỷ');
    expect(money(8_570_000_000)).toBe('8,57 tỷ');
    expect(vndExact(5_229_350_000)).toBe('5.229.350.000 đ');
  });
});

describe('today as a partial day', () => {
  it('opening hours share: 0 before 8:00, 0,5 at 14:00, 1 after 20:00', async () => {
    const { default: dayjs } = await import('dayjs');
    expect(openFraction(dayjs('2026-12-20T07:30:00'))).toBe(0);
    expect(openFraction(dayjs('2026-12-20T14:00:00'))).toBe(0.5);
    expect(openFraction(dayjs('2026-12-20T21:00:00'))).toBe(1);
  });

  it('only the last day is cut; pace and outlook count it as a part day', () => {
    const full = sampleDays(branches, '2026-12-20');
    const half = sampleDays(branches, '2026-12-20', 0.5);
    const last = (rows: typeof full) => rows.filter((d) => d.date === '2026-12-20');
    expect(half.filter((d) => d.date < '2026-12-20')).toEqual(full.filter((d) => d.date < '2026-12-20'));
    last(half).forEach((d, i) => expect(Math.abs(d.revenue - last(full)[i].revenue / 2)).toBeLessThanOrEqual(10_000));
    expect(sampleDays(branches, '2026-12-20', 0).filter((d) => d.date === '2026-12-20').every((d) => d.revenue === 0 && d.invoices === 0)).toBe(true);
    expect(paceOn('2026-12-20', 0.5)).toBeCloseTo(19.5 / 31);
    const o = kpiOutlook(195_000_000, 310_000_000, '2026-12-20', 0.5);
    expect(o.daysLeft).toBe(11.5);
    expect(o.forecast).toBeCloseTo(310_000_000); // 10 tr per day × 31
  });
});
