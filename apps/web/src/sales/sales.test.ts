import { describe, expect, it } from 'vitest';
import { vndExact, branchMonth, brandOf, daysUntil, kpiOutlook, paceOn, paceStatus, suggestedTarget, type SalesBranch } from './sales';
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
    expect(vndExact(codes.reduce((a, c) => a + suggestedTarget(c), 0))).toBe('8.570.000.000\u00a0đ');
  });

  it('a day without a sổ thu is said, not shown as 0; waiting money is not revenue', () => {
    const days = testDays(branches, '2026-12-03').filter((d) => !(d.code === 'CN01' && d.date !== '2026-12-01'));
    days.find((d) => d.code === 'CN02' && d.date === '2026-12-03')!.waiting = 500_000;
    const [a, b] = branchMonth(branches, days, '2026-12-03');
    expect(a).toMatchObject({ revenueDay: null, waitingDay: 0, revenueMonth: 8_000_000, missing: ['2026-12-02', '2026-12-03'] });
    expect(b).toMatchObject({ revenueDay: 9_500_000, waitingDay: 500_000, missing: [] });
  });

  it('brand is the name before " · "', () => {
    expect(branches.map((b) => b.brand)).toEqual(['Tay Ga Hoàng Gia', 'Nồi Tay Ga', 'Sài Gòn Tay Ga']);
  });

  it('month totals add up', () => {
    const days = testDays(branches, '2026-12-19');
    const m = branchMonth(branches, days, '2026-12-19');
    expect(m.reduce((a, b) => a + b.revenueMonth, 0)).toBe(days.reduce((a, d) => a + d.revenue, 0));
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
});

it('money is written in full, to the đồng', () => {
  expect([0, 10_270_000, 999_960_000, 5_229_350_000, 1_070_967_741.9].map(vndExact)).toEqual(['0\u00a0đ', '10.270.000\u00a0đ', '999.960.000\u00a0đ', '5.229.350.000\u00a0đ', '1.070.967.742\u00a0đ']);
});
