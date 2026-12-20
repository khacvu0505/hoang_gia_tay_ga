# Chỉ tiêu KPI — a real "Mức mặc định" (still browser-only)

Status: **done 2026-12-20** (approved, option A: "ok làm theo đề xuất đi").

## Problem (checked)
- "Mặc định" is a made-up number in code (`defaultTarget` → `profile(code).target`, `sales/sampleSales.ts:82`).
- To change it you edit month 12/2026 (`KpiTargetsPage.tsx:389-397`): December's target and the baseline are mixed.
- Unset months carry the previous month over (`targetFor`, `sales/kpiTargets.ts:64`): a special month (Tết +30%)
  spills into the months after it.
- "Chốt" stores only a date, so an approved month's numbers would still move if the baseline changed.

## Decision
**A: a month with nothing set uses the default** (× days ÷ 31). No carry-over, no "first month".

## Steps
1. `sales/kpiTargets.ts`
   - Defaults store `hg.sketch.kpiDefaults.v1` = `{ values: { CN10: 280000000 }, updatedAt }` (31-day month amount).
     A branch not in it uses the sample suggestion (`profile(code).target`).
   - `targetFor` / `monthTargets`: set for the month → "Đã sửa"; else the default for that month → "Mặc định".
   - Approvals become `{ at, frozen }`: "Chốt" saves the number every not-edited branch had, so later default changes
     do not move an approved month. Old saved approvals (a plain date) still load. "Mở lại" drops the frozen numbers.
   - Remove carry-over (`carried`, `prevMonth`, `SALES_FIRST_MONTH` use in targets).
2. `pages/KpiTargetsPage.tsx`: tabs **Theo tháng | Mức mặc định**.
   - Mức mặc định: one number per branch (31-day month), type to save, brand filter, quick ±%, "Đưa về số gợi ý",
     "Cập nhật lần cuối dd/mm hh:mm", a note that approved months keep their numbers.
   - Theo tháng: texts about "tháng đầu" / "theo tháng trước" replaced by "chưa sửa = mức mặc định".
3. Tests (store, defaults, frozen approvals, old approvals format), demo script part 8, HANDOFF.

Checks: `pnpm -r test`, lint, build, browser (edit a default → unset months follow, approved month does not; 0 server writes).

## Done
As planned. Also: `TargetInput` moved to `sales/TargetInput.tsx`; unset months round to 1 tr for both suggested and
set defaults (before: suggestion rounded to 10 tr). Browser check: approved 01/2027 stayed 290 tr after CN01 default
→ 400; open 03/2027 followed (400), 04/2027 = 387 (×30/31); old approval format loads; 0 errors, 0 server writes.
Follow-up (same day, user: rows should follow the %): quick-adjust shows a per-row preview "→ 319 tr" (green/red)
until "Áp dụng"; no % is picked on load (click a chip again to clear); % clears after applying. Both tabs.
