# Chỉ tiêu KPI — sample screen (bản phác, saved in the browser only)

Status: **done 2026-12-20**, approved ("ok làm màn chỉ tiêu KPI mẫu theo đề xuất đi").

- **Where:** menu Thiết lập → "Chỉ tiêu KPI" (tag "Bản phác"), `#/kpi-targets`. Links from Kinh doanh (KPI card, branch drawer).
- **Screen:** the data month; 22 rows: branch, brand, revenue so far, **KPI tháng (editable, in tr)**, default (suggested), % reached
  with the new target. Brand filter, company total, "Về mặc định" (confirm).
- **Storage:** `localStorage` key `hg.sketch.kpiTargets.v1` = `{ "2026-12": { "CN10": 250000000 } }` (only changed branches).
  No DB, no API. A same-tab event keeps Kinh doanh and Tổng quan in step. Invalid values (≤ 0, empty) are not saved.
- **Code:** `sampleSales.ts` exports `defaultTarget(code)`; `branchMonth(..., targets?)` uses an override when present.
  `sales/kpiTargets.ts` = store + `useKpiTargets(month)`.
- **Real version later:** DB table per branch per month + Excel import; who sets KPI is a part 8 question.

Checks: unit tests (override, store parse of bad JSON), lint, build, browser (edit CN10 → Kinh doanh turns it green;
reload keeps it; Về mặc định), demo script part 8.

## Done

As planned. Files: `sales/kpiTargets.ts` (+ test), `sampleSales.ts` (defaultTarget, branchMonth targets), `pages/KpiTargetsPage.tsx`,
App.tsx (route + menu), SalesPage / BranchSalesDrawer ("Sửa chỉ tiêu" links), OverviewPage. Browser: CN10 280 → 200 turns
53,1% → 74,4%, overview warning gone, total 8.570 → 8.490 tr, survives reload, "Về mặc định" clears; typing 0 puts the old
value back; 0 server writes.
