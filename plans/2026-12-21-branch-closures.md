# Lịch nghỉ chi nhánh — set the days a branch (or the whole company) is closed

Status: **built 2026-12-21, waiting for user review** (steps 1–6 done; step 7 partly: no DB on this machine, so the
closure SQL tests and the browser check are still to run). Approved: start now, user reviews tonight. Answers: (1) build now; (2) show in
demo or not — decide later; (3) closure wins + warn about punches on closed days; (4) KPI effect skipped for now;
(5) who may set closures — later, with roles (user thinks branch manager or owner).

User (21/12): branches can close on their own days — Tết reopening differs (one branch opens mùng 8, another mùng 9),
a branch can close one day for a staff trip. "Nên thêm vào web luôn, nó là 1 chức năng." On holidays / Tết no daily
message is sent.

This **reopens the 20/12 decision** "no holiday list" (HANDOFF "Decisions"): the automatic rule (a day with no punch in
the whole company = "không có dữ liệu") stays, and closures are added on top for days when only some branches close.

## Where things live today (checked)

- Summary SQL `apps/api/src/summary/daily.sql.ts`: `days` keeps only days with a punch somewhere (line ~46);
  `base` = every staff × every day; `att` marks no punch = `absent` (line ~74); `branchSelect` sets
  `source_status` = `received` / `missing` (line ~100–116).
- Rebuild after a change: `SummaryService.rebuildData(from, to)` (`summary.service.ts:58`), used by rules
  (`rules.service.ts:156`). Rules are the pattern to copy (list / preview / create, lock, rebuild).
- Web: "Chưa nhận" tag `DashboardPage.tsx:343-345`; missing branches for "Cần chú ý" `dashboard/attendanceDay.ts:72`;
  "Đủ x/22" `OverviewPage.tsx:81`; API count `dashboard.service.ts:62` (`branchesMissing`).
- Menu `App.tsx:59-77`: group **Thiết lập** has Quy tắc chấm công, Chỉ tiêu KPI.
- Sales / KPI are browser-only samples (`apps/web/src/sales/`), not in the DB.

## What the user sees

**New menu item** Thiết lập → **Lịch nghỉ chi nhánh** (after Quy tắc chấm công). Own page, because it is used by
attendance, the Tổng quan page, and later the daily message and KPI — not only by attendance rules.

Page:
- Button **Thêm ngày nghỉ** → form: Chi nhánh (**Tất cả** or pick one or more), Từ ngày, Đến ngày (same day = 1 day),
  Lý do (short text: "Tết", "Đi du lịch", "Sửa cửa hàng").
- Table, newest first: Chi nhánh · Từ – Đến (n ngày) · Lý do · Sửa / Xoá. Filter: upcoming / past / one branch.
- Before saving a past date: a line "Sẽ tính lại chấm công từ dd/mm đến dd/mm" (like Quy tắc chấm công).

Effects of a closed branch-day:
- Its staff get **no row** that day: not Vắng, not counted in "Có mặt x/y" (y = staff of open branches).
- Chấm công → Theo chi nhánh: grey tag **"Nghỉ · <lý do>"** instead of "Chưa nhận"; not in "Cần chú ý";
  Tổng quan data status "Đủ 21/22 · 1 chi nhánh nghỉ".
- Whole company closed (Tất cả): header says "dd/mm/yyyy: cả công ty nghỉ (Tết)" instead of "không có dữ liệu".
- Punches on a closed day (someone came in anyway): proposed — **the closure wins**, the day shows "Nghỉ", and the
  page shows "có N lượt chấm trong ngày nghỉ" so nobody misses it. (Open question 3.)

## Steps

1. **DB** (I write the files; **the user runs** `pnpm --filter api db:migrate`): table `core.branch_closure`
   (id, branch_id NULL = all branches, date_from, date_to, reason, created_at). Seed: no closures (demo numbers unchanged).
2. **API** `closures` module: `GET /closures`, `POST /closures`, `PUT /closures/:id`, `DELETE /closures/:id`.
   Check: from ≤ to, branch exists, reason ≤ 100 chars. Each write locks, saves, then rebuilds the summary for the
   changed dates (old + new range on edit). Tests.
3. **Summary SQL**: new source `closure_src`; drop `base` rows of a closed branch-day; `branchSelect` gets
   `source_status = 'closed'` (+ reason). `dashboard.service.ts:62` counts closed apart from missing. Tests with
   VALUES sources (same style as `daily.sql.spec.ts`), including "no closures = numbers identical to today".
4. **Web page** Lịch nghỉ chi nhánh (antd Table + Form + RangePicker, plain Vietnamese).
5. **Web effects**: "Nghỉ" tag, "Cần chú ý", Tổng quan status, whole-company header. Tests for `attendanceDay.ts`.
6. **Docs**: HANDOFF (decision changed, new page), demo script (optional short step), this plan's Status.
7. Checks: `pnpm -r test`, `pnpm -r lint`, `cd apps/web && pnpm build`; browser check without saving anything.

Not in this change: daily message (not built yet — when it is, it skips whole-company closed days and does not list
closed branches as "chưa gửi"); KPI / sales (sample only; see question 4); per-person leave (nghỉ phép — a different
feature, meeting question 17).

## Done (21/12)

- `apps/api/prisma/schema.prisma` + migration `20261221000000_branch_closure` (table + 2 columns on `mart.daily_branch`).
- `src/summary/daily.sql.ts`: `closure_src`; closed branch-days drop out of `base`; `branchSelect` → `closed`, reason,
  `closed_punch_staff`. Tests in `daily.sql.spec.ts` (run only with a DB).
- `src/closures/` module: GET / POST / PUT / DELETE `/closures`, each write rebuilds the touched days. Unit tests.
- `src/dashboard/dashboard.service.ts`: `branchesClosed` per day; `closedReason`, `closedPunchStaff` per branch.
- Web: page `pages/ClosuresPage.tsx` (menu Thiết lập → Lịch nghỉ chi nhánh), `closures/closures.ts`; Chấm công tag
  "Nghỉ · lý do", drawer note, empty state; "Cần chú ý" warns when people punched on a closed day; header line names a
  whole-company closure; Tổng quan "· N chi nhánh nghỉ"; "Có mặt" card sub-line.
- `scripts/demo-reset.sh`, `scripts/cloud-reset.sh`: truncate `core.branch_closure` too.

Known limits: a staff member whose home branch is closed but who works at another open branch that day gets no row
(counts by home branch, like rules). Hosted DB (`docs/deploy.md`) also needs the migration before its API is updated.

## Risks

- **Demo is 22–23/12.** Step 3 changes the core summary SQL. With zero closures the numbers must stay identical
  (test + `SEED_CHECK`), but the safe choice is to **build after the demo**, or build now and not show it.
- No login yet: anyone with the page can add a closure, which hides "Vắng" for that branch. Fine locally; needs roles
  before going online.

## Open questions (user)

1. Build **before or after** the demo?
2. Show it in the demo as a new page, or keep it for after?
3. Punches on a closed day: closure wins (proposed), or the day counts as open?
4. Later, KPI: does a closed day reduce the month's selling days ("cần bán mỗi ngày")? → also ask the client.
5. Who may set closures (owner / HR / branch manager)? → ask the client; matters once there is login.
