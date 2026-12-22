# Chi nhánh, nhân sự + Kết nối phần mềm

Status: **built 2026-12-22, migration applied, waiting for the user's review** (approved in advance: "plan xong thì implement luôn").
Checked: types, lint, builds, unit tests with a fake DB, new read queries on the local DB (read-only), both pages in Chrome with
faked replies (1440 light, 390 dark). Same demo numbers with the new summary SQL. After the migration: all API tests pass and every page opens with real data. Real saves run by the user with
`node scripts/try-saves.mjs --save`: 24/24 checks right.

Source: design doc, section "Các module của web quản lý" (★ Dữ liệu gốc, ★ Nguồn dữ liệu) and "Quy ước nhận dữ liệu".

## Why these two can start now, and what cannot

| Asked in the design doc | Now | Why |
|---|---|---|
| Branches, staff | **yes** | tables exist, only filled by the seed |
| Map of attendance codes, "chưa map" queue | **yes** | 41 "Mã NV lạ" rows in the demo data must be fixed one by one today |
| Attendance sent by API with a key | **yes** | our own format, no client account needed |
| Status and log per source, recalculate a range | **yes** | data is there; `POST /summary/rebuild` has no button today |
| KiotViet connection | **no** | needs the client's account (retailer, ClientId, Secret), and it is not decided that sales come from KiotViet (`docs/meeting-questions.md` 22–23). The page says what is needed; nothing pretends to be connected |
| Google Drive folder | **no** | needs the client's folder and a Google account |
| Shifts (ca làm) | **no** | client has not answered (design doc, part D) |
| KPI targets | done | own page already |

## Part A: Chi nhánh, nhân sự (`#/catalog`)

- **Nhân sự**: search, filter by branch / status; add; edit name, branch, first day, last day; delete only when the person has no punch.
- **Chi nhánh**: add, rename; delete only when nothing uses it. Codes cannot be edited (files refer to them).
- **Mã chưa nhận ra**: unknown staff / branch codes in open error rows, one line per code. "Là nhân viên đã có" saves the
  code as another code of that person; "Thêm nhân viên mới" creates the person. Both then retry every waiting row of that code.
- Numbers stay right over time:
  - someone counts from the first day to the last day, both included. Today a leaver would be "vắng" forever and a new
    person "vắng" on every past day. Empty = no limit (all seed staff);
  - a day with a punch always counts, even outside those dates: data is never hidden;
  - moving branch has a date: earlier days stay with the old branch;
  - every change rebuilds the summary from the first day it touches.

## Part B: Kết nối phần mềm (`#/sources`)

- One card per source with its real state; last 14 days: enough / some branches missing / none / closed.
- Attendance by API: `POST /ingest/attendance`, header `X-API-Key`, rows with the same 4 fields as a file, at most 5,000.
  Same checks, raw copy, error queue. The same body twice changes nothing. A punch we already have is kept as an *ignored*
  row, not an open error: machines resend overlapping data all the time.
- Keys: named, shown once, only a hash is stored, can be switched off.
- Log of everything received (file or API); "Tính lại số liệu" for a range of days.

## Database (one migration, only adds)

`20261222000000_catalog_and_sources`: `core.staff.start_date/end_date`, `core.staff_move`, `core.code_alias`,
`core.api_key`, `raw.upload_file.method`. Existing rows keep today's meaning. **The user runs it**
(`pnpm --filter api db:migrate`); until then the new API code cannot read staff.

## Known limits

- No login yet: anyone who can open the web can edit this and create keys. Fine on one computer, not on the internet.
- No history of who changed what (module Nhật ký thao tác).
- A new branch also shows up in the sample sales, so "KPI 8,57 tỷ" changes: do not add branches before the demo reset.
- A file without a branch column uses the person's current branch for the punch, also for days before a move. It only
  affects "đã nhận" for that branch, not who is late or absent.

## Steps

1. Schema + migration. 2. Summary SQL (dates, moves) + tests; check the demo numbers do not change. 3. Code lookup with
other codes, retry of error rows. 4. Catalog API. 5. Keys, push, day status API. 6. Two pages. 7. Checks, docs.
