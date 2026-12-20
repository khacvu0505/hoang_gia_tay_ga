# Kinh doanh sketch — round 2 (still sample numbers, no DB)

Status: **done 2026-12-20**, approved ("umm làm theo đề xuất đi").

1. **Branch KPI columns**: "Còn thiếu" (target − month so far), "Cần/ngày" (còn thiếu ÷ days left), "Dự kiến cuối tháng"
   (month so far ÷ days passed × days in month, as % of KPI). Pure functions in `sampleSales.ts`, unit-tested.
2. **Branch drawer** (click a row or a ranked branch): cumulative revenue vs the even-pace KPI line, the numbers of
   item 1, and the branch's % KPI vs its brand's average.
3. **Tổng quan "Cần chú ý"**: up to 3 branches "Chậm" KPI, tagged **"KD · mẫu"** (sample), linking to Kinh doanh with
   the branch drawer open (`#/sales?branch=CN10`). **Sales page**: 3 brand cards (revenue month, % KPI).

Checks: unit tests, web tests, lint, build, browser (light/dark/phone), demo script part 8.

## Done

All 3 items. Files: `sales/sampleSales.ts` (kpiOutlook, cumulative, behindBranches + tests), `sales/BranchSalesDrawer.tsx`,
`charts/SalesChart.tsx` (CumulativeChart), `pages/SalesPage.tsx`, `pages/OverviewPage.tsx`, `dashboard/attendanceDay.ts`
+ `dashboard/parts.tsx` (Attention gets `tagColor` and `open`). Extra: inline tab icon in `index.html` (the browser asked
for /favicon.ico → 404). Checked by hand: CN10 280 − 148,7 = 131,3 tr; ÷ 12 = 10,9 tr/day; 148,7 ÷ 19 × 31 = 242,6 tr = 86,7%.
