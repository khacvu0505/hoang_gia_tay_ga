import { describe, expect, it } from 'vitest';
import { money, vndExact, behindBranches, branchMonth, brandOf, cumulative, dailyByBrand, daysUntil, kpiOutlook, paceOn, paceStatus, suggestedTarget, type SalesBranch } from './sales';
import { testDays } from './testDays';

const branches: SalesBranch[] = [
  'Tay Ga Hoàng Gia · 394 Nguyễn Chí Thanh',
  'Nồi Tay Ga · 140 Lê Văn Sỹ',
  'Sài Gòn Tay Ga · 75 Ký Con',
].map((name, i) => ({ code: `CN0${i + 1}`, name, brand: brandOf(name) }));

describe('sales of a month', () => {
  it('the days from the 1st; suggested targets never move (the 22 branches make 8,57 tỷ)', () => {
    expect(daysUntil('2026-12-03')).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    const codes = Array.from({ length: 22 }, (_, i) => `CN${String(i + 1).padStart(2, '0')}`);
    expect(money(codes.reduce((a, c) => a + suggestedTarget(c), 0))).toBe('8,57 tỷ');
  });

  it('a day without a sổ thu is said, not shown as 0; waiting money is not revenue', () => {
    const days = testDays(branches, '2026-12-03').filter((d) => !(d.code === 'CN01' && d.date !== '2026-12-01'));
    days.find((d) => d.code === 'CN02' && d.date === '2026-12-03')!.waiting = 500_000;
    const [a, b] = branchMonth(branches, days, '2026-12-03');
    expect(a).toMatchObject({ revenueDay: null, waitingDay: 0, revenueMonth: 8_000_000, missing: ['2026-12-02', '2026-12-03'] });
    expect(b).toMatchObject({ revenueDay: 9_500_000, waitingDay: 500_000, missing: [] });
    expect(cumulative(days, 'CN01', '2026-12-03', 31_000_000).map((d) => d.total)).toEqual([8_000_000, 8_000_000, 8_000_000]);
    expect(dailyByBrand(branches, [], '2026-12-02')).toEqual([{ date: '2026-12-01' }, { date: '2026-12-02' }]);
  });

  it('brand is the name before " · "', () => {
    expect(branches.map((b) => b.brand)).toEqual(['Tay Ga Hoàng Gia', 'Nồi Tay Ga', 'Sài Gòn Tay Ga']);
  });

  it('month totals add up, and brand totals equal the company total per day', () => {
    const days = testDays(branches, '2026-12-19');
    const m = branchMonth(branches, days, '2026-12-19');
    expect(m.reduce((a, b) => a + b.revenueMonth, 0)).toBe(days.reduce((a, d) => a + d.revenue, 0));
    for (const row of dailyByBrand(branches, days, '2026-12-19')) {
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
    const days = testDays(branches, '2026-12-19');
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
