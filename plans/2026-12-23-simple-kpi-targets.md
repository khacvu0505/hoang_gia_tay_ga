# Chỉ tiêu KPI: as short as possible

Status: **done (approved and built 23/12), not committed yet.** Web tests, build and a Chrome check with faked answers pass.

## Why (user, 23/12)

"Chỗ chỉ tiêu kinh doanh nên làm ngắn gọn nhất có thể thôi." Today: 2 tabs, 3 steps, approve / reopen, +/− % with preview, a second table of default amounts, a source column,
a reminder on Tổng quan, 4 confirm windows (744 lines in two page files).

## What stays

- **One page, one table:** month picker, the total, and per branch one box "Chỉ tiêu (triệu)". Type, Enter, saved. For the month with sales also "Đã bán" and "% đạt".
- **One rule:** a month without its own number uses the month before; without any, the sample number. Changing a month never changes an earlier one.
- Kinh doanh, Tổng quan and the branch detail keep their KPI figures (thẻ, % đạt, chậm/đúng tiến độ). They read the same `targetFor`.

## What goes

Tab Mức mặc định, Chốt / Mở lại, the 3 steps, +/− %, "Bỏ sửa đổi", source column, the tag "tạm tính / đã chốt" on Kinh doanh, the reminder on Tổng quan, days ÷ 31.

## Not changed

Still saved in this browser only, still said on the page. To the DB (per branch and month) only when the client says they want targets: separate plan, needs a migration.

## Steps

1. `kpiTargets.ts` + tests: one store, carry-over from the month before. The old default and approval keys in the browser are no longer read.
2. `KpiTargetsPage.tsx` rewritten, `KpiDefaultsPanel.tsx` deleted, `SalesPage`, `OverviewPage`, `BranchSalesDrawer` cleaned.
3. Tests, Chrome check with faked answers, demo script (steps 0.5 and 8b), HANDOFF.
