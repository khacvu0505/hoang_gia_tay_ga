# Plan — Attendance demo slice (3 days)

Status: **approved 2026-12-19; step 7 revised 2026-12-20 (see "Step 7 — revised")**. Steps 1–6, 7a–7g and 9 (reset script + demo script) done (2026-12-20); dry run done 2026-12-20 (3 UI bugs fixed, script numbers corrected).
Created: 2026-12-19 · Client meeting: ~2026-12-22/23 (not fixed yet). Plan fits 3 days; a 4th day = buffer for fixes and the dry run.
Design doc: https://claude.ai/artifact/QYXjB7CVRixmbvPmGmHBLd

## Goal

One thin, working slice of the attendance part, on fake data, running on a laptop.
It must show the full flow and help ask the client the open questions on screen:

CSV upload → raw → clean (+ error queue) → rules → daily summary → dashboard → report preview.

## Scope

In:
- Fake data: 4 branches, ~30 staff, 2 weeks of punches, with a few bad rows on purpose.
- Upload CSV with simple column mapping (pick which column is staff code / time / type).
- Error queue for bad rows (unknown staff code, bad time, missing field, duplicate).
- Rules page: late-after time, grace minutes, early-leave time, per branch. "Recalculate" button for a date range.
- Daily summary tables (`mart`) computed by SQL, idempotent (delete + insert per date range in one transaction).
- Dashboard: late / absent / early per day and branch, list of people, "chưa nhận" status per branch.
- Report preview: the 08:30 and 20:30 message as text on screen (no sending).
- Banner on every screen: "Dữ liệu mẫu — không phải số thật".

Out (say "next phase" in the demo):
- KiotViet, Zalo, email sending, AI summary, login / 2FA / roles, deploy (Neon/Railway/R2), file storage, shifts and leave.

## Stack (local only)

- `docker compose`: Postgres 16.
- Backend: NestJS (Node 24, pnpm), Prisma for schema + migrations, raw SQL for the summary step.
- Frontend: React + Vite + Ant Design (+ antd charts or Recharts).
- Monorepo: `apps/api`, `apps/web`, `packages/seed` (fake data generator).

## Data model (minimal)

```
raw.upload_file      (id, filename, sha256 UNIQUE, uploaded_at, row_count)
raw.attendance_row   (file_id, row_no, payload jsonb)

core.branch          (id, code, name)
core.staff           (id, code, name, branch_id)
core.punch           (id, staff_id, branch_id, punch_at timestamptz, type in/out, file_id)
                     UNIQUE (staff_id, punch_at)
core.rule            (id, branch_id NULL=all, late_after time, grace_min, early_before time,
                      valid_from date, valid_to date NULL)
core.ingest_error    (id, file_id, row_no, reason, payload jsonb, status open/fixed/ignored)

mart.daily_attendance (date, staff_id, branch_id, first_in, last_out,
                       status on_time/late/absent, late_min, early_min, missing_out bool)
mart.daily_branch     (date, branch_id, staff_total, present, late, absent, early, source_status)
```

Times stored as `timestamptz`; "which day" uses `Asia/Ho_Chi_Minh`.

## Calculation rules (assumed defaults, all editable on the Rules page)

- Late: first "in" after `late_after + grace_min` (default 07:30, grace 0).
- Absent: no punch on a work day. Sunday is a day off (guess, to confirm). No shifts/holidays in this slice.
- Early leave: last "out" before `early_before` (default 17:30).
- Missing out: has "in" but no "out".
- Rule used = the one valid on that date, branch rule before the global rule.

## Steps (one checkpoint per step; tests before moving on)

Day 1 — data in
1. Create monorepo, docker compose Postgres, Prisma schema + first migration.
2. Fake data generator (`packages/seed`): branches, staff, 2-week CSV with ~5% bad rows.
3. Upload API: parse CSV → `raw` → validate → `core.punch` or `core.ingest_error`. Duplicate file (same sha256) is refused.
   Tests: parsing, each error reason, re-upload is a no-op.

Day 2 — numbers
4. Summary SQL: rebuild `mart.*` for a date range in one transaction.
   Tests: hand-checked cases (on time, late by 1 min, grace, absent, missing out, branch rule vs global rule).
5. Rules API + "Recalculate" endpoint.
6. Web: upload screen (with column mapping) + error queue screen.

Day 3 — screens and demo
7. Web: dashboard and rules screen — **revised, see below**.
8. ~~Report preview screen~~ — **cut (2026-12-20)**. Show the 08:30/20:30 message as sample text in the design doc instead.
9. Demo script + question list (below), reset script to reload fake data, dry run once (keep half a day).

### Step 7 — revised (2026-12-20)

The user sent a sample admin dashboard (PDF) to follow. Take the **layout pattern only** (no name, colors or logo from that product).

- 7a. App shell: left sidebar with groups (Tổng quan · Dữ liệu: Tải lên, Dòng lỗi · Thiết lập: Quy tắc), top bar
  (search box, time zone "Asia/Ho_Chi_Minh", theme switch), greeting banner with the data date. Banner "Dữ liệu mẫu" stays.
- 7b. Theme: **default follows the device** (prefers-color-scheme); switch Sáng / Tối / Theo hệ thống, saved in the browser.
  Charts follow the theme. Pages load lazily (smaller first load; measure gzip before/after).
- 7c. Dashboard APIs (read-only, from `mart`): days (chart), branches for a date, people for a date/branch, staff search,
  one staff's history, branch list. Tests compare with `expected.json`.
- 7d. Dashboard: greeting banner → KPI card row → "Hôm nay" (**"Cần chú ý" box first**: branches with no data, people late
  3+ times in the last 7 days, open error rows; then status donut, late by branch, branch table with drill-down to people)
  → "Theo thời gian" (date range + day/week, late/absent line chart, top late people).
- 7e. Custom KPI cards: "Chỉnh bố cục" → show/hide + ↑↓ order from ~10 card types. **Saved per browser (localStorage)**;
  per account later, when login exists. Drag and drop: later.
- 7f. Search (⌘K): staff code/name, branch, page name → staff opens a 2-week history drawer.
- 7g. Rules screen: version table + form for a new version; shows "Đã tính lại từ … đến …".
  Added: "Xem trước" (read-only preview: late/absent/early now vs after, e.g. 07:20 → late 27 → 110).

If time runs out, cut in this order: ~~report preview~~ (cut) → top late people → week view → search → chart (table only).

## Demo script → client questions

| Screen | Show | Ask |
| --- | --- | --- |
| Upload | Upload a CSV, see bad rows in the queue | How do you send attendance data (upload, Drive, API)? By what time? Can you send a real export? |
| Rules | Change 07:30 → 07:20, press Recalculate, numbers change | Late at 07:20 or 07:30? Grace minutes? Different per branch? Shifts, part-time, holidays, leave? |
| Dashboard | Late/absent by branch and day | What else does the chairman want to see? How many branches exactly? |
| Report (sample text in doc) | 08:30 and 20:30 text | Is this format OK? Evening report at 20:00, 20:30 or 21:00? Zalo OA ready? |
| Rules (late minutes) | 5 min grace, 07:36 → 6 min late | Count late minutes from 07:30 or from the end of grace? Rule by home branch or by punch branch? |
| Dashboard cards | "Chỉnh bố cục" | Who uses the dashboard? Each person needs their own cards (→ login per account)? |

## Checks

- `pnpm -r test` (API unit tests for parsing and summary SQL).
- `pnpm -r lint`.
- Manual: reset → upload → recalc → dashboard numbers match the hand-checked cases.

## Risks

- Built on guesses (CSV format, 07:30). Rules live in the DB, so changing them later is small.
- 3 days is tight; the cut order above protects the core flow (upload → numbers → dashboard).
- Fake numbers could be mistaken for real ones → banner on every screen.

## Open questions for you (before starting)

1. Folder name/location: `~/Documents/Mine/hoanggia-report` OK?
2. Prisma OK, or do you prefer TypeORM / Drizzle?
3. Ant Design alone OK, or do you want Refine on top (slower to start)?
4. Do you have any real sample file from the client's attendance machine?
