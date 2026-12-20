# Chỉ tiêu KPI — set targets for any month (still a sketch, browser only)

Status: **done 2026-12-20** (approved: "ok làm theo đề xuất đi").

Today the screen only shows the data month (`KpiTargetsPage.tsx:20`, `monthKey = lastDate.slice(0, 7)`). Storage is already
by month (`kpiTargets.ts:7`, `{ "2026-12": { CN10: … } }`), so only the screen and the default need to change.

1. **Month picker** at the top (antd month picker): from the first data month to 12 months ahead; quick choices "Tháng này",
   "Tháng sau". The URL keeps the month: `#/kpi-targets?month=2027-01`.
2. **Months with no sales yet**: hide "Đã bán / Đạt"; note "Chưa có doanh thu — đang đặt trước chỉ tiêu".
3. **Quick tools** (so 22 branches × many months is not 22 typings each time):
   - "Chép từ tháng trước" (copy every branch's target from the month before);
   - "Tăng/giảm tất cả …%" (e.g. +5% for Tết month), rounded to 1 tr.
   Both ask to confirm and show how many branches change.
4. **Default per month** follows the number of days: 28-day February gets less than 31-day months
   (`defaultTarget(code, month)` = today's default × days ÷ 31, rounded to 10 tr). December stays as now (8.570 tr).
5. Kinh doanh and Tổng quan keep using the month of the day being viewed (December in the sample).

Not now: a 22 × 12 year grid (one screen for the whole year). Possible later; the month view plus "copy from last
month" covers planning for the demo.

Checks: unit tests (default by days, copy, % change), lint, build, browser (set Jan 2027, copy, +5%, back to Dec
unchanged), demo script part 8.

## Done

As planned. Extra found in the browser test: the page now follows `?month=` changes while open (back button, links), and
`#/kpi-targets` with no month goes back to the data month. Browser: Dec CN10 200 → Jan copy (8.490 tr) → +5% (8.920 tr,
CN10 210) → Feb default 7.740 tr → Dec unchanged → Kinh doanh CN10 uses 200 → resets leave storage empty; 0 server writes.
