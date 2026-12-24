# Kinh doanh: one page per branch

Status: **built 23/12 (approved by the user the same day, Excel export added), on branch `feat/new-feature`.** Not yet opened with a real login.

## Goal (user, 23/12)

A detail page for each branch: revenue per day, per month, against the same period, and if possible the hóa đơn of that branch.

## What exists (checked in code and in the local DB)

- A row on Kinh doanh opens a **drawer** (`BranchSalesDrawer.tsx`): this month, KPI, the periods compared, "Chép lời nhắn". Tổng quan and Trợ lý AI link to it with `#/sales?branch=CN10`.
- `GET /sales/days` sends only the newest month, so past months cannot be looked at. `GET /sales/compare` has the periods per branch.
- Hóa đơn are in `core.repair_bill` (+ items), index on branch and date. Shown today only on Duyệt sổ thu and Khách hàng; there is no list per branch.
- Local data: one total per branch and day from 01/01/2025, single lines and hóa đơn only for 12/2026 (about 95–150 hóa đơn a branch). All sample, except the 3 photos of 23/12.

## What to build

The page **replaces the drawer** (two places with the same numbers would be one too many). Same address, `#/sales?branch=CN10`, now with `&month=2026-11`: refresh, Back and the old links keep working.

From top to bottom:

1. **Head:** "‹ Kinh doanh", branch name, code, brand. Month picker (first month with data to the newest). A list to change to another branch.
2. **Month panel:** revenue, ▲/▼ against the **month before** and against the **same month last year**, each with its dates and amount. KPI, what is still missing, "Chép lời nhắn" only for the newest month.
3. **Two tabs:**
   - **Theo ngày:** the line chart, then a table: day, revenue, visits, same day number last month, money still waiting. "Chưa có sổ thu" where there is none, never 0. A click on a day shows the hóa đơn of that day.
   - **Theo tháng:** the last 12 months next to the same months a year earlier (existing `PairBars`), a table with ▲/▼. A click on a month opens it.
4. **Hóa đơn** of the chosen month or day: number, day, plate, customer, total, state (Đã khớp sổ thu / Chưa có trong sổ thu / Chờ duyệt). A click opens the items and the photo (existing `BillView`, read only). Search by number, plate or phone. 20 a page.

### Rules

- Revenue = approved sổ thu lines only. The hóa đơn total is **never** added to it, and the page says so in one line.
- Comparing keeps the rule of "So với kỳ trước": same number of days, only days with a sổ thu on both sides, no % under half. The newest month ends on the newest day that is over; a past month is whole.
- KPI targets start in 12/2026 and live in the browser: older months show no KPI.
- The old sample days are one total per day, so their number of visits is not real: show "–", not 1.
- Owner only, as Kinh doanh is today.

## Steps

1. API, read only, owner only, no migration:
   - `GET /sales/branch/:code?month=YYYY-MM`: the days of the month, the days of the two months compared with, both comparisons.
   - `GET /sales/branch/:code/months`: total per month for 24 months.
   - `GET /sales/branch/:code/bills?month=|date=&q=&page=`: the hóa đơn with items.
   Tests on fixed rows: month ends, 29/02, missing pages, waiting lines, no old data, wrong code or month, a trưởng cửa hàng is refused.
2. Web: the page, links and rows go to it, the drawer goes away. Tests.
3. Browser check with faked answers: 1440, 1024, phone, both themes, Back and refresh.
4. Docs: HANDOFF, demo script, `docs/he-thong.html`.

## Added with the approval (user, 23/12): Excel

Button "Xuất Excel": one file for the month shown, 4 sheets (Theo ngày, Theo tháng, Hóa đơn, Chi tiết hóa đơn), made in the browser (`sales/xlsx.ts`, `sales/branchFile.ts`).
Written on top of `fflate`, which was already in the lockfile. `write-excel-file` was not used: its newest version was one day old and brought an unknown package.

The sheet Theo ngày has no "Cùng ngày tháng trước" and no "Đang chờ duyệt" (user, 23/12); the page keeps both.

As built, other than planned: the short periods of the old drawer (3 days, 7 days, quarter, year) are one line in the panel; the chart is in the tab, not in the panel.

## Not in this plan

Correcting a hóa đơn from this page (stays on Duyệt sổ thu), the page for trưởng cửa hàng.
