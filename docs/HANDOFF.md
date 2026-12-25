# HANDOFF — Tay Ga Hoàng Gia · Báo cáo quản trị

Read this first in every new session. Update **Trạng thái** and **Việc tiếp theo** at the end of every session.
**System overview with flow drawings: `docs/he-thong.html`** (since 23/12, one file, opens without internet, Vietnamese). Keep it in step with the app: when a flow, a page or a status changes, change it there too, with the date at the top. No customer data in it.
Old design doc: Claude Doc https://claude.ai/artifact/QYXjB7CVRixmbvPmGmHBLd. **Do not update it any more (user, 23/12)**; it is out of date (still says KiotViet) and is kept only as history.

## Trạng thái (2026-12-26)

**Goal now:** **demo 2** (sổ thu + hóa đơn, kinh doanh, khách hàng, and Trợ lý AI), no fixed date, on sample data, running locally, and **a link the client can open any time** (24/12, see "Việc tiếp theo"). Script: `docs/demo-script.md`. In parallel: waiting for real data from the client (see "Việc tiếp theo").

| Module                                                                     | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Chấm công**                                                              | Real slice: upload CSV → punches + error rows → daily summary (API + Postgres). 22 real branch names, 152 fake staff, 07/12–20/12/2026 (every day). Shops open every day (client, 20/12); a day with no punch in the whole company = "không có dữ liệu" (Tết/holidays, no list). Plan `plans/2026-12-20-no-sunday-off.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Chấm công: bảng công tháng and view Tháng** (25/12)                      | Built, not committed; **needs the migration `20270101000000_day_mark` first**. Upload of the monthly grid saves marks, new people and moves in one go. View Tháng: công per person, days at other branches with their codes, nghỉ, nửa ngày, trễ, vắng, who came to help, Excel. Link `#/attendance?month=2026-12`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Chấm công: who, not only how many** (22/12, new look 23/12)              | One panel: people at work, one mark per person, one sentence. "vắng", "trễ" … open the list of people. Chart Trễ và vắng (day / week; a click on a day opens it), Trễ nhiều nhất, the branches with the names of who is absent, late, left early or has no time out (user, 23/12: names instead of marks and counts; branches with nothing to see share one line), brand filter for the whole page (`GET /dashboard/days?brand=`, `/dashboard/top-late?brand=`). Links: `#/attendance?date=…`, `?list=absent`, `?branch=3`. The five cards and "Chỉnh bố cục" are gone (23/12).                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Tổng quan**                                                              | Sales panel (with the month against the same days of last month, 23/12), people panel, Cần chú ý (attendance + sales), "Số liệu đã về đủ chưa".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Nhập chấm công (with Cần xử lý inside since 23/12) / Quy tắc chấm công** | Real (DB). The daily job of the **Kế toán** for all 22 branches (user, 24/12; one common format). Missing branches are named, 25 files a page: choose file → look → done, columns asked only when not recognised, fix form with pick lists. Plan `plans/2026-12-22-simple-flow.md`: parts A and B built. "Cần bạn trả lời" under the file box asks questions (whose code, Vào or Ra) and one answer settles every row behind it; words are kept in `core.type_word`. Rules are versioned by start date.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Tải file Excel** (new 22/12)                                             | Attendance upload takes `.xlsx` and `.csv`, dates `2026-12-07 07:25` or `07/12/2026 7:25` (day first), type in/out or Vào/Ra. No migration; run `pnpm install` (new package). Preview comes from `POST /uploads/preview` (saves nothing). **A real .xlsx upload was saved right 24/12, on a copy of the DB** (`scripts/try-saves-2.mjs`). Plan `plans/2026-12-22-upload-xlsx.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Lịch nghỉ chi nhánh** (new 21/12)                                        | Real (DB), Thiết lập menu. Days a branch (or all) is closed: its staff are not Vắng, branch shows "Nghỉ · lý do", not "Chưa nhận". Migration is in the local DB; seen in Chrome with faked answers (23/12). **Saving a closure worked 24/12, on a copy of the DB** (`scripts/try-saves-2.mjs`). Plan `plans/2026-12-21-branch-closures.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Kinh doanh** (from the DB since 23/12)                                   | Revenue = approved sổ thu lines: `GET /sales/days` (`apps/api/src/sales/`), one source for Kinh doanh, Tổng quan and Chỉ tiêu KPI (`useSales.ts`). Shows the **newest day that is over**, the month of that day only. No page for a day, or only removed lines = "Chưa có sổ thu", counted as 0 in the month and named; every line waiting = "chờ duyệt", named too. Money that waits is shown beside, never added. Rows without a photo = sample, said on the page. KPI targets are still browser-only and made up. Page (23/12): month panel, 3 cards, So với kỳ trước, 22 branches in 3 groups (**Chậm nhiều** = more than 10% behind, a guess: ask the client; called "Cần gọi ngay" until 23/12), branch page with "Chép lời nhắn cho chi nhánh". A branch opens its own page, with past months (23/12); the page of all branches still shows the newest month only.                                                                                                               |
| **Chỉ tiêu KPI** (one table since 23/12)                                   | Browser-only (localStorage). Month picker + one number per branch; type, leave the box, saved. A month without its own number uses the newest month before it, else the sample number (total **8,57 tỷ**). No approval, no lock, no % tool.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Chi nhánh, nhân sự** (new 22/12)                                         | Real (DB), `#/catalog`. Add / edit people and branches, first and last working day, moving branch from a date (old days stay with the old branch), other codes for the same person or branch. Unknown codes are asked about on Cần xử lý (moved there 22/12). Changes recalculate attendance.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Kết nối phần mềm** (new 22/12)                                           | Real for attendance, `#/sources` (menu Thiết lập): 14-day received strip; folded under "Dành cho kỹ thuật viên": keys for machines (`POST /ingest/attendance`, header `X-API-Key`), receive log, "Tính lại số liệu". Sổ thu, hóa đơn: one Drive folder per branch (says "Chưa kết nối" without the Google key).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ↑ both                                                                     | Plan `plans/2026-12-22-catalog-and-sources.md`. Needs `pnpm --filter api db:migrate` on each machine. Real saves tried by the user 22/12 with `scripts/try-saves.mjs --save`: 24/24 checks right.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Người dùng, Đăng nhập** (new 22/12)                                      | Real (DB). Roles since 24/12: chủ công ty (everything), **kế toán** (all 22 branches, 9 pages, none of the owner's settings; the API enforces it). 30-day cookie, first password shown once. The login page shows the two demo accounts as one-click buttons, only under `pnpm dev`, never in the built web (user, 22/12). Code `apps/api/src/auth/`, `apps/web/src/auth/`, `#/users`. A new API route is owner-only unless marked `@AlsoAccountant()` / `@Public()`; `auth.spec.ts` lists the open ones. Migrated, login tried by the user 22/12. Plans `plans/2026-12-22-users-login.md`, `plans/2026-12-24-two-roles-accountant.md`.                                                                                                                                                                                                                                                                                                                                                 |
| **Thông báo** (new 22/12)                                                  | Real (DB), `#/notifications`, owner only: on/off, 1–3 hours a day, Zalo, receivers (they send a 6-digit code to the bot), Gửi thử. A timer in the API (`apps/api/src/reports/`) sends the daily message by itself. **New text 24/12** (`morning.ts`): only **today's** punches, everyone late or absent by name with their branch, shops that did not send, then the month so far against the same days of last month. Back in the menu under Thiết lập. Migrated 22/12. **Never sent to the real Zalo yet: needs `ZALO_BOT_TOKEN` in `apps/api/.env`.** Plan `plans/2026-12-22-notifications.md`.                                                                                                                                                                                                                                                                                                                                                                                      |
| **Sổ thu, hóa đơn → khách hàng** (22/12)                                   | Real (DB), **main part of demo 2**. Built: Drive scan, reading with OpenAI, Confirm / Draft rules, page **Duyệt sổ thu** (`#/ledger`, 23/12). Page **Khách hàng** (23/12): search, add, history. Approved lines feed Kinh doanh. Not built: cheaper reading with two models (chosen 23/12, not tested). Off without the two keys (`docs/setup.md`). Plan `plans/2026-12-22-ledger-photos-to-customers.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Trợ lý AI** (new 23/12)                                                  | Menu item **Trợ lý AI**, owner only: a chat about revenue, attendance, people often late and missing data. The AI picks 4 read-only functions of ours and writes the sentence; our code does the sums and checks every number in the answer. Model `gpt-6.2-sol`, about $0.0076 a question, own limit `ASSISTANT_LIMIT_USD` (default $5 a month, 0 = off). Goes to OpenAI: question, revenue per branch, counts, staff codes; no names, no customers. **Hidden** without `OPENAI_API_KEY` or before its migration has run. A **chart** comes under the answer only when the question compares or goes over time (the AI names the chart, our code draws it from our data). In the real app: **one question asked 23/12 17:27** (usage saved, about 4,600 tokens in), before the charts were built; nobody has written down whether the answer was right. **Charts not tried in the real app yet.** Plans `plans/2026-12-23-ai-assistant.md`, `plans/2026-12-23-ai-assistant-charts.md`. |
| Báo cáo chi nhánh, Vấn đề                                                  | Not built. The greyed "Sắp có" items were taken out of the menu 23/12.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Tin báo cáo qua Zalo** (trial, 21/12)                                    | Not in the app. Only a trial script `scripts/zalo-bot-test.mjs` (sample text; not needed any more: the real message was sent from the link on 24/12). See "Zalo report trial" below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**Look (23/12, plan `plans/2026-12-23-new-look-in-app.md`):** the user's own design rules, "bảng đồng hồ xe tay ga lúc chạy đêm". Dark by default, one button for light.
All colours, sizes and motion are in `apps/web/src/look/look.css` (CSS variables) + `theme.tsx` (antd). Rules to keep: **orange only** for this period, the chosen item and the main
button; grey = before; green / red only up / down, always with an arrow; logo red only on the logo; the 3 brand colours always beside the name. Font Be Vietnam Pro, numbers in Saira.
Every page starts with `<Page>` + `<PageHead>`, waits with `<Loading>`. The entrance runs once; a filter change moves old → new in 350 ms (`useTween`); `prefers-reduced-motion` turns it all off.
Phone: bottom bar with 4 items, lists instead of tables, 44 px buttons. The user turned down: leaning ticks as the month chart, dry navy / grey dashboards, anything that looks like a copy of Sentora.

Last checks (2026-12-23, Trợ lý AI): API 341 passed + 2 skipped, web 115, lint and web build clean; the chat walked through in Chrome with faked answers (`.dev-tools/app/ask.mjs`, `ask-charts.mjs`: 1440, 1024, phone, both roles, switched off). When the machine is busy, `rules.preview.spec.ts` can pass its 5 seconds and fail; alone it passes.
Before that (2026-12-23, new look): API 320 passed + 2 skipped, web 112, seed 15, lint and web build clean. Chrome with faked answers: 14 pages at 1440 / 1024 / 390 in both themes (no overflow, no cut text, contrast 4.5:1, no console error) and the pages used like a person. Not done: a look at the page with the real API after login.
Before that (2026-12-23, shorter menu + daily pages): web 110/110, API 316 passed + 2 skipped, seed 15, lint and web build clean; seen in Chrome with faked answers (desktop, phone, both roles).
Before that (2026-12-22, simple flow + login): web 101/101, API 221 passed + 2 skipped, seed 9/9, lint and builds clean.
Part B and login walked through in Chrome with faked answers. Migrations `type_words` and `users` are in the local DB (user, 22/12); after the reset: 4,118 punches, 165 waiting, 1 file;
CN01's account sees 9 of 152 people, 1 of 22 branches, no company file. Not tried yet: a real store file sent by `cn01`, a real .xlsx.
The demo is frozen on another machine (user, 22/12), so this machine is free for new work.
New summary SQL gives exactly the same demo numbers as before (compared row by row, read-only).
Before that (2026-12-21, Lịch nghỉ chi nhánh, DB up + migrated, demo data not loaded yet): web 57/57, API 101 passed +
15 skipped (the new closure SQL tests ran and passed), `pnpm -r lint` clean, web build OK. Not yet seen in a browser with data.
**Git (22/12):** everything up to the Zalo report is commit `ce3eae4` on branch **`feat/new_func`**, pushed; `master` is still `99819bc` (not merged).
The user commits and pushes; Claude never does.
**Git (23/12, evening):** all work of 23/12 is commit `8ff5150`, pushed, and **merged into `master`** (PR #1, `f0f171a`). Other machines: `git switch master && git pull`.

## Steps to start (new machine)

The fake data is generated the same way every time, so a new machine rebuilds the **identical** database from the
repo — no export needed (checked 2026-12-20: the local DB matched the reset counts exactly).
Needs: Docker Desktop, Node **24+** (root `engines`), pnpm 10 (via corepack).

**Commands, step by step: `docs/setup.md`** (Vietnamese; keep the steps there only).

Expected after reset: branches 22, staff 152, rules 1, files 1, punches 4118, open errors 165, summary rows 2128.
Browser-only things (KPI edits, light / dark) stay in the old browser — the demo checklist clears them anyway.

Only to move data someone **changed by hand** (uploads, rule edits) — a real export:

```bash
docker exec hoanggia-db pg_dump -U hoanggia -d hoanggia -Fc > hoanggia.dump                                   # old machine, read-only
docker exec -i hoanggia-db pg_restore -U hoanggia -d hoanggia --clean --if-exists < hoanggia.dump             # new machine, after db:up + db:migrate
```

## Run it (daily)

```bash
cd ~/Documents/Mine/hoang_gia_tay_ga
pnpm db:up                                  # Postgres in Docker, container hoanggia-db, port 5433
pnpm --filter api db:migrate                # after pulling code with a new migration (21/12: branch_closure)
cd apps/api && pnpm start:dev               # API  http://localhost:3100
cd apps/web && pnpm dev                     # Web  http://localhost:5173
```

Checks: `pnpm -r test`, `pnpm -r lint`, `cd apps/web && pnpm build`.
`pnpm demo:reset` **wipes and reloads the local DB** (asks to type RESET) — the user runs it, never Claude.
Expected after reset: branches 22, staff 152, rules 1, files 1, punches 4118, open errors 165, summary rows 2128.

## Layout

- `apps/api` NestJS + Prisma. Summary SQL: `src/summary/daily.sql.ts` (skips days with no punch at all). `GET /dashboard/meta` → `{firstDate, lastDate}`.
- `apps/web` React 19 + antd 6 + dayjs, own SVG charts (Recharts and dnd-kit were taken out 23/12). Pages in `src/pages/`; look in `src/look/` (`look.css`, `Look.tsx`, `motion.ts`);
  menu in `src/shell/`; charts in `src/charts/` (`MonthWave`, `PairBars`, `LateAbsent`, `PeopleTicks`); attendance in `src/dashboard/`; sales in `src/sales/`
  (`sales.ts` + `view.ts` calculations, `useSales.ts` loading, `kpiTargets.ts`).
- `packages/seed` fake data generator (writes files only). `scripts/demo-reset.sh` (local DB), `scripts/cloud-reset.sh`
  (hosted DB, user only). Hosting guide: `docs/deploy.md`. API CORS: `WEB_ORIGIN` (comma list) + `WEB_ORIGIN_PATTERN` (regex).
- `plans/` one file per change, with Status. `docs/demo-script.md` the meeting script. `.dev-tools/` (git-ignored)
  playwright-core + Chrome scripts and screenshots for browser checks.

## Decisions already made (do not reopen without the user)

- **Simple first (user, 22/12), for every feature:** the users are employees who are not technical. Smallest version that does the job,
  one main button, plain Vietnamese, pick instead of type, technical parts folded away. A feature nobody can use is not worth building.

- Attendance shows no day-to-day ▲/▼; it says how the day is against the 14-day average. Kinh doanh compares yesterday with the same weekday a week before, only over the branches that have both sổ thu (23/12).
- Sales follow the real today; attendance follows uploaded files (usually 1 day behind) — the header line explains it.
- A day with no punch in the whole company just says "… không có dữ liệu chấm công" (grey) — no holiday list needed for that (user, 20/12).
  **Changed 21/12:** branches can close on their own days (Tết reopening mùng 8 vs mùng 9, a staff trip) → **Lịch nghỉ chi nhánh**,
  set by hand. Closed branch-day: staff not Vắng, branch not "chưa gửi"; the closure wins even if someone punched (shown as a
  warning in Cần chú ý). Holidays / Tết: no daily message (when messages exist). Not decided: KPI effect of closed days
  (later). Closures are set by the chủ công ty or the Kế toán (user, 24/12).
- Week view = average per working day; needs ≥ 2 weeks with data.
- Colours: see "Look" above (23/12). `theme.tsx` sets the primary tints by hand because the automatic shades of antd do not fit.
- Money: from 1 tỷ show "x,xx tỷ", below "x,x tr"; exact value on hover.
- No "Bản phác" labels. Honest notes kept: Kinh doanh "Có số liệu mẫu…" (while sample rows are in it), Chỉ tiêu KPI "Chỉ lưu trên trình duyệt này…", yellow "Dữ liệu mẫu" banner.
- **No KiotViet (user, 22/12)** — removed from the app and the current docs (old plans keep the word as history). Revenue = sổ thu.
  Photos arrive after the day ends, so "Hôm nay đến giờ này" was taken off Kinh doanh (23/12).
- **Sổ thu (user, 22/12):** every payment must be in it; a hóa đơn is optional per shop. **Draft money is not revenue** until the
  Kế toán (or the chủ công ty) approves it (who: user, 24/12). **Changed 24/12 (user: nobody has time to approve 22 branches): a line that matches counts by itself**, only the others need a person. Rule: next point.
- **What counts by itself (user, 24/12, `check.ts`):** (1) the hóa đơn has the same plate and amount, or without a hóa đơn the page has a total that adds up and two readings agree; (2) the day is known: written, or two matching hóa đơn say the same, or a person picked it;
  (3) no other warning. A phone that cannot be one (not 10 digits, or not 03, 05, 07, 08, 09) counts as no phone, without a warning (user, 24/12); typed by hand it is still refused. A missing phone is never said as a warning, only "không có SĐT" in the column of the customer. No phone and no total do not hold a line back. No hóa đơn **and** no Tổng thu = waits (`no_total`). Only the totals that are written are compared (user, 24/12: CN06 writes only Tổng thu; the empty cash and transfer totals were taken for 0 and the page got a false "trang cộng không khớp"). A hóa đơn corrected by hand = waits (`bill_edited`).
- **The two papers correct each other (user, 24/12; `merge` and `weakFit` in `check.ts`):** joined also when the plate or phone is one digit off, or the plate is unreadable and the bike is the same, if the money is the same and only one pair fits. The sổ thu wins (read twice), a known customer wins over it, a phone is corrected only by a known customer.
  An amount on the hóa đơn that cannot be read has its own words (`bill_unread`), apart from a wrong sum (`bill_total`); each warning is on its own line.
  **Changed 24/12 night (user):** plates one digit apart: **the sổ thu goes first** on both papers (a known customer still wins over it). The line says "Biển số lấy theo sổ thu: … Hóa đơn đọc ra …" until a person approves it, because the sổ thu can be the misread one (CN06 line 1, 23/12). A hóa đơn read twice is matched with the plates of both readings. A day that is wrong only in its year (scribbled 2026 read as 2025) takes the year of the upload, if it is then at most 7 days old; logged as `auto`.
  **Changed 25/12 (user):** a hóa đơn with another day than the sổ thu takes the day of the sổ thu when plate and money are the same and no phone or model says otherwise; logged as `auto`. Not when a person chose the day, and not when more hóa đơn agree on one other day than there are for the page (the page's day may be the misread one).
  **Changed 26/12 (user):** the day of the sổ thu goes first also when the phone or model differs (another phone is still asked about by itself) and when more hóa đơn agree on another day, as long as both readings of the page say the same day. A page sent more than 7 days late no longer waits with "Chỉ cần kiểm tra ngày" when both readings say the same day, it is not to come, and it is under 180 days old (`MAX_AGE_DAYS`, a guess: a misread year is about a year away). Plan `plans/2026-12-26-ledger-day-goes-first.md`.
  A page without Tổng thu and without hóa đơn now says on top why its lines wait (user, 25/12). When the hóa đơn of a waiting line (same plate, same money, 14 days) came in at another branch, the page says so and links there (`elsewhere` in `review.service.ts`).
  The number beside **Duyệt sổ thu** in the menu counts sổ thu pages that wait, not lines and not loose hóa đơn (user, 25/12).
  **Money is never corrected.** Only its unit is worked out (user, 24/12): a number over 500.000 that is whole thousands is full đồng ("1.700.000" on a hóa đơn is the 1700 of the sổ thu). Full đồng of 500.000 or less still looks like thousands, so a line of **50 million or more waits** (`big_amount`; the level is a guess, ask the client). Full đồng under 50.000 can still slip through. Other money = joined, waits. Shown on the line as "Đã tự sửa …", logged as `auto`.
- Menu names (23/12): Tìm kiếm, Trợ lý AI · Tổng quan, Chấm công, Kinh doanh, Khách hàng · Nhập chấm công, Duyệt sổ thu · Thiết lập: Người dùng, Chi nhánh, nhân sự, Kết nối phần mềm, Quy tắc chấm công, Lịch nghỉ chi nhánh, Chỉ tiêu KPI, Thông báo (back 24/12). "Hỏi AI" was renamed to **Trợ lý AI** (user, 23/12).
- **Trợ lý AI (user, 23/12):** the AI never calculates and never touches the DB; a chart only when the question needs one; own look, nothing copied from the competitor.
- KPI month with nothing set = the newest month before it (user, 23/12; replaces "Mức mặc định" × days ÷ 31 of 20/12). No approval step.

## Data traps

- Since 22/12 the reader understands `7h30` and `vao`. Demo data plants `IN1` / `OUT1` / `3` and a date without time instead; duplicates are
  set aside by themselves. Demo counts: 165 waiting, 12 from the 21/12 file (before: 206 and 15; the frozen demo machine still has those).
- A code or word answered on Cần xử lý counts for **all** stores. If two stores' machines both use code `12` for different people, this is
  wrong: check with the first real file.
- Excel may store staff code `0012` as `12` → "Mã NV lạ". One row per day with Giờ vào / Giờ ra columns is not supported: needs a real export.
- The same data sent as CSV and again as .xlsx is not counted twice, every row is set aside as "Trùng" (Đã bỏ qua).

- **New migration 21/12 (`branch_closure`)**: until `pnpm --filter api db:migrate` runs, the API breaks (summary SQL reads the
  new table) and `pnpm demo:reset` fails (it truncates it). Run migrate first, then reset.

- **New migration 22/12 (`catalog_and_sources`)**: same as above, the new API code breaks on staff, uploads and rebuilds until it has run.
- **New migration 22/12 evening (`type_words`)**: uploads and Cần xử lý break until it has run. It also sets aside old open duplicates.
- Adding a branch changes the sample sales total (KPI 8,57 tỷ); adding people changes the attendance counts. `pnpm demo:reset`
  puts both back and also clears other codes and moves; API keys stay.
- Deleting a branch that has a rule would turn it into a company rule (`rule.branch_id` ON DELETE SET NULL): the API refuses it.
- **New migration 22/12 night (`users`)**: the whole API answers 500/401 until it has run, and nobody can log in until an account exists:
  `pnpm demo:reset` makes `admin` and `ketoan` (password `demo1234`, local only), or `pnpm --filter api user:create --login … --name …`.
- **New migration 23/12 (`photos`)**: until it has run, Chi nhánh, nhân sự shows an error (it checks `raw.photo` before allowing a delete).
- **New migration 23/12 (`20261226000000_assistant`)**: one new table. Until it has run only the button Trợ lý AI is missing; the rest works.
- **New migration 22/12 (`reports`)**: Thông báo shows an error until it has run; the rest works. The resets keep its hours and receivers, so a
  switched-on machine with a token **really sends the demo numbers**: switch it off when not testing. Do not run two servers with one bot token
  on two databases: both would send.
- `pnpm demo:reset` deletes all accounts and logs everyone out. It needs the API **built and running**.
- "Vắng" and the totals leave out stores that have not sent that day; the Có mặt card says "N chi nhánh chưa gửi".
- Old trưởng cửa hàng accounts are locked Kế toán accounts now. **"Mở khoá" gives that person all 22 branches** (the page asks first). Rows with the reason `other_branch` are only from files sent before 24/12.

- Pages read the date range (`/dashboard/meta`) once when opened: after a reset (or an upload in another tab) press **F5**, else the picker still stops at the old last day.
- If one branch is closed while others are open, its staff show **Vắng** that day; rotating days off per person would too (ask the client).
- Sales numbers change every 5 minutes / every day → never quote fixed sales numbers in the script (KPI 8,57 tỷ is fixed).
- KPI edits live in **this browser's localStorage** (`hg.sketch.kpiTargets.v1`; the old `kpiDefaults` and `kpiApproved` keys are no longer read); the
  dotted line of the month chart and all % follow them.
- Browser checks: `.dev-tools/app/` (git-ignored): `pages.mjs <dark|light> <width> [pages…]`, `act.mjs [sales|attendance|shell|phone|states|still]`, all `/api` faked, web from `:5173`. At most two at a time,
  with four the pages time out. SVG `<text>` has no `innerText` (use `textContent`).

## Sổ thu and hóa đơn (paper books, photos read 2026-12-22)

Source: the user's explanation + photos of 1 sổ thu page (10/10/2026) and 7 hóa đơn (18–20/12/2026). Photos are **not** in the
repo (they show customer phones and plates) — keep it that way.

**Planned use (user, 22/12):** branches upload the photos to Google Drive before midnight → a morning job reads them → matching data =
Confirm, the rest = Draft for the Kế toán → originals kept in R2 → **customers are created / updated so their history can be
seen**. Plan `plans/2026-12-22-ledger-photos-to-customers.md`. Flow drawing:
https://claude.ai/artifact/KRqyiybF1ogzp76AbAZ8aU (private to the user). Decided 22/12: runs at 00:30 + 7:00, one Drive folder per
branch, customer = phone number across all branches (**since 24/12 visits without a phone are shown by plate**, see START HERE), login + roles first (**already built** on `feat/new_func`).
**Trial 22/12:** Drive reading works (service account `drive-reader`, folder `hoang_gia_report`); OpenAI **gpt-6.2-sol** read all amounts and
plates right on the 8 samples, about $130/month at 25 photos per branch per day. Scripts, keys and results are only in `.dev-tools/` on the
user's machine (git-ignored; results hold customer data). Matching on a pretend day: 10–11 of 12 lines
Confirm, 0 wrong, 7 of 7 planted mistakes caught. Still needed before going live: photos of one branch, same day.
**Building started 22/12:** steps 2a + 2b done: Drive folder per branch, "Quét ngay", timer 00:30 / 7:00 (`apps/api/src/photos/`,
`apps/web/src/sources/PhotosCard.tsx`). Off until `GOOGLE_DRIVE_KEY_FILE` is in `apps/api/.env`. R2 left for later. Steps 3a (tables, migration
`20261223100000_ledger`) and 3b (Confirm / Draft rules, `apps/api/src/photos/check.ts`) and 3c (reading with OpenAI + saving)
are done. Reading is off until `OPENAI_API_KEY` is in `apps/api/.env`; then every photo found is sent to OpenAI, up to $10 a month. First real reading
23/12: 8 of 8 photos, one phone digit wrong, $0.14, all Draft because the sample page is dated 10/10. Step 4, the page **Duyệt sổ thu**
(hidden until a photo was read), and step 5, the page Khách hàng, are built 23/12; one line was approved for real by the user.
Tried for real 23/12: 8 of 8 photos saved. **Before the demo:** take `GOOGLE_DRIVE_KEY_FILE` and `OPENAI_API_KEY` out of `apps/api/.env`, restart the API, `pnpm demo:reset`,
so the card says "Chưa kết nối" as in the demo script. **To show Trợ lý AI, keep `OPENAI_API_KEY`** and take out only the Google key: without it the app never opens Drive.

**Meaning (user, 22/12):** sổ thu = every payment, including the hóa đơn and small jobs (an oil change). Hóa đơn = for bikes with
bigger repairs, kept so the shop knows what was done when the customer returns. So **revenue = sổ thu only; never add hóa đơn on top**.

**Sổ thu, one page per day:** STT · NGÀY · BIỂN SỐ · LOẠI XE · DỊCH VỤ · TM · CK · GHI CHÚ.

- Money is in **thousand đồng** (160 = 160.000 đ). TM = cash, CK = bank transfer (common abbreviations, not confirmed).
- The NGÀY column does not hold a date but a code: TT, FB, XQ, ĐN, GT. Meaning unknown (guess: where the customer came from).
- DỊCH VỤ = the job + customer phone for small jobs, or just "Bill" + phone when there is a hóa đơn. **No hóa đơn number is written**,
  so matching needs date + plate + phone + amount.
- Page foot: Tổng thu 32.665 − Tổng chi 747 = 31.918; − CK 11.838 = TC 20.080 (guess: cash left to hand in). Checked: TM 20.827 +
  CK 11.838 = 32.665. That day: 16 paid rows, 11 "Bill" (31.145) + 5 small (1.520). Row 17 is "Bill" + phone, no plate, no amount.

**Hóa đơn (Nồi Tay Ga form):** plate + bike model, phone (sometimes a name) on the "Tên" line, up to 18 item lines + amount, total, date,
printed serial (001…016 seen), and "03" top right on all 7 (guess: book or branch number). No TM/CK, no mechanic, no branch filled in.

- One amount can cover several lines (a bracket: the 399 service package). Free/warranty lines are written 0.
- "Ghi chú" at the bottom lists worn parts (guess: not fixed yet, to suggest at the next visit).
- 6 of 7 have a total and all 6 add up. No. 006 has no total: one free line + engine oil 180 → **a hóa đơn can be small too**, so amount
  does not tell which jobs get one. It is not a VAT invoice (the footer says to ask for VAT separately).

**Traps:**

- The form lists 12 Nồi Tay Ga branches; the demo has 14 (extra: 222 Bình Long, 563 Quang Trung). **The numbers clash**: form CN1–CN12 =
  demo CN06–CN17 (form CN12 = 120 Nguyễn Xí, demo CN12 = 242A Lãnh Binh Thăng). See meeting question 6.
- Plates have no province/series part (4–5 digits), so a plate alone may not identify a bike.
- Kinh doanh counts "Số lượt khách" (one line of the sổ thu = one; the user mixed up "Lượt thu" with revenue, 23/12), not hóa đơn (changed 23/12).

**Ask the client:** what TT/FB/XQ/ĐN/GT mean; what "03" and TC mean; is there a sổ chi.

## Zalo report trial (started 2026-12-21, not finished)

**Wish:** the owner gets the short morning report (attendance, yesterday's sales, Cần chú ý, link) on his personal Zalo
every day. The sender does not matter (user, 21/12). Sample text: inside `scripts/zalo-bot-test.mjs` (882 characters).

**Channel picked for the trial: Zalo Bot** (https://bot.zaloplatforms.com/docs/). Facts read on 21/12:

- Any personal Zalo account creates a bot: OA "Zalo Bot Manager" (VNG, gold tick) → Tạo bot → "Zalo Bot Creator" → name
  starts with "Bot" → the token arrives as a Zalo message. The app asked the user for a **verification step** first
  (not in the docs; the user will do it later).
- `POST https://bot-api.zaloplatforms.com/bot<TOKEN>/sendMessage` with `chat_id`, `text` (1–2000 characters), optional
  `parse_mode` `markdown` / `html`. The `chat_id` comes from a message the person sends to the bot (`getUpdates` →
  `result.message.chat.id`; `getUpdates` is for local tests only and does not work while a webhook is set).
- Free plan: 3.000 messages/month, 50 users per bot, group chat is "Beta". Pro 129.000đ/tháng is "Sắp ra mắt".
- Error codes: 422 = bot may not message this chat, 429 = monthly quota used up, 401 = bad token.

**Not known yet (the trial answers these):**

- Can the bot send by itself at 08:30 when the person has not messaged it recently? Docs do not say; the FAQ answer did not load.
- Do plain line breaks show correctly? (If not, try `send --md`.)

**Trial steps (user):**

```bash
mkdir -p .dev-tools && echo 'ZALO_BOT_TOKEN=<token>' > .dev-tools/.env          # git-ignored; never paste the token in chat
node --env-file=.dev-tools/.env scripts/zalo-bot-test.mjs me                    # checks the token
node --env-file=.dev-tools/.env scripts/zalo-bot-test.mjs chat                  # then message the bot; prints ZALO_CHAT_ID=… → add to .env
node --env-file=.dev-tools/.env scripts/zalo-bot-test.mjs send                  # sends the sample report
# two days later, without messaging the bot: run "send" again → tells us if the bot can send on its own
```

**Fallback if the bot cannot send on its own (code 422):** a chat group owned by a Zalo OA (GMF) — needs a verified
business OA on the Tăng trưởng package (2.500.000 đ/năm) + group fee from 25.000 đ/tháng; the OA can post any time.
OA "tin Tư vấn" by API only reaches a person within 7 days of their last interaction. ZNS templates do not fit
(approved templates only, short parameters, no links). Prices from zalo.solutions/oa/pricing, read 21/12.

_(Written 21/12. Since 22/12 Thông báo has the timer, the receivers and the attendance rules in the API; an always-on server is still missing. Sales are in the message since 24/12.)_
**To build it for real:** the API has no timer and no receiver table; the Cần chú ý
logic lives in the browser (`apps/web/src/dashboard/attendanceDay.ts`, `apps/web/src/pages/OverviewPage.tsx`) and must
move to the API; an always-on server and login are needed (the link in the message); sales lines stay sample numbers
until sổ thu is read. Keep the sender swappable (Zalo Bot / OA group / email).

## Before the demo (user)

1. `pnpm demo:reset` (type RESET). Do **not** upload the 21/12 file beforehand (it is uploaded live).
2. Colour: the button at the bottom of the menu (dark is the default).
3. Chỉ tiêu KPI: total must be **8,57 tỷ**; if not, browser Console: `localStorage.removeItem('hg.sketch.kpiTargets.v1')`, then reload.

## Việc tiếp theo

**26/12: chosen days on the page of a branch (Kinh doanh → a branch).** "Từ ngày – Đến ngày" beside the month picker, one day or up to 366, `#/sales?branch=CN02&from=2026-12-18&to=2026-12-20`. Revenue, against as many days just before and the same days last year, chart in at most 12 columns, table, hóa đơn and Excel all follow it. No KPI there (that is for a month). `GET /sales/branch/:code?from=&to=`, `/bills?from=&to=`; reads only, no migration. Seen in Chrome with made-up answers (1440, 1024, phone). Built, not committed; the running API must be restarted. The page of all branches still has only its "đến hết ngày" of the newest month. Plan `plans/2026-12-26-branch-chosen-days.md`.
**26/12: the day of the sổ thu goes first, and an older day no longer waits for a person.** Built, not committed. Page of 18/12 of CN02, sent 26/12: its lines of 08502 and 07661 wait only for the day, so they should count by themselves at the next scan (9.789.000 đ). Not tried for real yet. See "Decisions already made".
**26/12: works added under the first sum of a hóa đơn count in its total.** Hóa đơn 015 (CN02): 3359, then Nhớt Máy + 180, Nhớt Láp + 90 = 3629. The AI put the two in the notes; now they become items when the items then add up to the written total exactly (`withAdded` in `check.ts`), else nothing changes and a person looks. Saved hóa đơn that wait are corrected at the next scan, without a new reading. Tried in memory on all 25 real readings of hóa đơn: only 015 changed. Built, not committed, not looked at in the browser. Plan `plans/2026-12-26-works-added-to-a-bill.md`. Its line in the sổ thu has no amount: a person still has to type it (revenue = sổ thu).
**26/12: a photo that is not a hóa đơn is a sổ thu; photos to sort are asked about on Duyệt sổ thu.** Built, not committed. Plan `plans/2026-12-26-not-a-bill-is-a-ledger.md`. Checks: API 479 passed + 2 skipped, web 149, seed 15, lint and web build clean. Not looked at in the browser. **Next (user):** restart the API, press Quét tất cả chi nhánh, and see that the waiting photo of CN02 becomes a sổ thu page.

**START HERE (updated 24/12 night).**

**Merged 24/12: `feat/so-thu-tu-khop` (matching lines count by themselves, made on the other machine) into `master`.** Conflicts solved in `Photo.tsx` and `LedgerPage.tsx`, both sides kept; the user commits. Checks: API 473 passed + 2 skipped, web 148, seed 15, lint and web build clean. Not looked at in the browser after the merge.

- **Fixed on the way:** a plate or a day that a person had corrected (or emptied) on a hóa đơn could be corrected back by the software when plate and money almost matched the sổ thu. Now it stays (`typed` in `ledger.service.ts`, with a test).
- **Real plates taken out** of code, tests, plans and this file (made-up ones instead: 10001, 10002, 10007). They are still in the git history (`de4185e`, pushed).
- **Open for the user:** the Zalo message without last month's numbers, see point 0b.
- The two machines have different local data: on this one the 3 lines of 21/12 were approved (2.360.000 đ), on the other one 2 counted by themselves (1.410.000 đ) and line 2 waits.

**Test with real photos of CN01 (user, 24/12 evening).** This machine only; the Railway link was not touched.

- **The local DB has no sample revenue any more:** the user ran `scripts/clear-sample-sales.sh` (takes out sổ thu, hóa đơn and customers without a photo; backup in `.dev-tools/backups/`) and removed the 3 trial photos of 23/12. Left: 4 photos of CN01, one page of 21/12 with 3 approved lines = 2.360.000 đ, 3 hóa đơn, no phones on the paper, so `core.customer` is empty. Attendance is still sample data. **`pnpm demo:reset` brings the sample back and deletes the real photos' data.** The demo script needs the sample data.
- **The OpenAI key had expired** (`expired_secret_key`); the user put in a new one and reading works. The app says only "Khóa sai hoặc không có quyền" for this; a clearer sentence was offered, not decided. The key on Railway was not checked.
- **Hóa đơn on the branch page now follow the day of their approved sổ thu** (their own day was misread, so they were hidden). Built, not committed. Plan `plans/2026-12-24-bill-day-from-ledger.md`.
- **Branch page, shorter (user, 24/12):** chart beside its table, the newest 7 days or months first, the rest behind "Xem đủ …"; under 1100 px under each other. The column "Cùng ngày tháng trước" is gone (still in the chart's tooltip). Built, not committed; seen in Chrome with made-up answers.
- **Khách hàng shows visits without a phone by plate (user, 24/12: "vẫn phải show theo biển số xe"):** plan `plans/2026-12-24-customers-by-plate.md`. Approved lines without a phone, one row per plate over all branches, phone and name "không có"; never joined to a customer with a phone, only linked. Read only: nothing in `core.customer`, no migration. `GET /customers/plate/:plate`, `#/customers?plate=10002`. Built, not committed.
- **A photo that failed once stayed hidden for 10 minutes (fixed 24/12, not committed):** `@Header('Cache-Control')` was also sent with errors, so the browser kept a passing Drive failure (seen with hóa đơn 050). Now only a photo that came is kept, and a small hóa đơn photo has a spinner and **Thử lại**. Photos are still fetched from Drive each time (about 1 second, 10 seconds seen once).
- **Open for the user or the client** (plates here are made up)**:** line 2 of the page 21/12 (plate 10002) has 200 + 750 in the sổ thu but 750 on hóa đơn 049; hóa đơn 045 was read as plate 10007, sổ thu 10001; the paper prints 394 Nguyễn Chí Thanh as CN2 (the app: CN01), so link folders by address.

**Correctness check (24/12): numbers, saving, access.** Report `plans/2026-12-24-correctness-check.md`.

- **Right:** revenue, periods, attendance, waiting numbers, Zalo text and Excel against separate sums; all 106 routes for the three roles; no way in without `DEMO_LOGIN`.
- **Real saves tried by the user 24/12** with `scripts/try-saves-2.mjs --save` on a copy of the local DB: **56 ĐÚNG, 0 SAI mới, 1 SAI đã biết** (error 1). Covers .xlsx, Lịch nghỉ, moves and Huỷ, future rules, Khách hàng, sổ thu by hand, a page sent twice, removing and reopening a hóa đơn, the kế toán account. The main DB did not change.
- **3 errors, all fixed 24/12, one test each:** (1) a page with every line removed = "chưa có sổ thu", no longer a day of 0 đ (a page that never had a line stays 0 đ: nobody came); (2) a branch whose lines all wait is named with "chờ duyệt", the same sentence on Tổng quan, Kinh doanh and Zalo (`bookGaps`, written twice: API `assistant/words.ts`, web `sales/view.ts`; change both); (3) the page of a person says "Chưa có dữ liệu" when the branch did not send its file. Month still 6.206.050.000 đ.
- **Second run by the user after the fixes, on a fresh copy: 57 ĐÚNG, 0 SAI.** Committed and pushed (`74c3d3f`), copy deleted. Not looked at on the client's link after the push. Still to try by hand: a photo read by OpenAI, Zalo, Trợ lý AI (report, part 5).

**Demo link for the client: online since 24/12, https://hoang-gia-admin.up.railway.app** (guide `docs/deploy.md`, plans `plans/2026-12-24-one-link-on-railway.md`, `plans/2026-12-24-demo-without-login.md`)

- **Where:** Railway, Hobby plan ($5 a month, the user's account), Singapore. Two services: `api` (web + API together) and `Postgres`. This database is separate from the one on this machine; nothing is copied between them.
- **Every push to `master` changes the client's link by itself** (migrations too). Look at it on this machine first.
- **Login is on again (24/12):** `DEMO_LOGIN` was removed, checked from outside. Accounts `admin` and `ketoan`, password chosen by the user (not `demo1234`). **Never set `DEMO_LOGIN` again while real data is there**; it is only for a link with sample data (`/?dev=true` then shows the login page).
- **Data: a copy of this machine** (user, 24/12: the link must show the same), with **real customers** from 8 photos of CN01. `pnpm cloud:copy` was run by the user 24/12. **Checked after a login (reading only):** 1 page of CN01 with 16 lines waiting, 7 hóa đơn not in the sổ thu, all 8 pictures open, Drive connected. **The password is an easy one for testing: the user has to change it (admin and ketoan) before the link goes to the client.** Plan `plans/2026-12-24-copy-this-machine-to-railway.md`, steps `docs/deploy.md` 3b. No sales before December there, so no comparison with last month. For either script: Add Public Access on `Postgres`, copy `DATABASE_PUBLIC_URL`, run, **remove it again** (off, checked 24/12). `pnpm cloud:reset` = back to sample data only.
- **Photos stay on Google Drive (user, 24/12).** **But the client asks for Messenger (24/12), open:** possible when branches message the company's Facebook Page one to one (webhook gives the picture's address; not built); no official way found to read an ordinary group chat. Not clear in Facebook's docs: is an app review needed when the senders are staff without a role on the app? **The branches use a Messenger group chat today (user, 24/12)**, so a Page would also be a new habit, with nothing gained over Drive: recommend Drive, one folder per branch, tried with 1-2 branches first. The client has not answered yet. A test Page "Hoang Gia Test" exists, nothing is connected to it. The Zalo bot could receive photos (its docs), not built, photo quality unknown. **Zalo group:** Zalo's guide (docs.zaloplatforms.com, BOT/best-practices/build-bot-interaction-with-group, read 24/12) names only two kinds of group messages for a bot: those that tag it and replies to it; it calls groups an internal test. A bot joins by the link "Mời Bot vào nhóm" in Zalo Bot Creator, tapped by the group's leader. **Tried 24/12 with a second bot in a test group** (`.dev-tools/zalo-group.mjs`): a text that tags the bot arrived, photos without a tag did not, also when sent again while the script was listening. So an ordinary Zalo group does not work for photos. A photo and a tag in one message: the user found no way to do it in Zalo. Replying to a photo with a tag: not tried. **Photos sent privately to the bot arrive without a tag** (1536 x 2048, 570 KB; the first download can answer 202 with nothing, 2 seconds later it is there). **Several photos sent at once: not proven.** Once 2 arrived in the same second; the user says 3 were sent when 1 came, but the script of that moment could miss messages; in the last run 1 came, number sent not confirmed. Only tried with `getUpdates`, not with a webhook. The user (24/12): without several photos at once, Zalo is no option. So Drive.
- **Drive is on** (`GOOGLE_DRIVE_KEY`, reading limit $2 a month): the link and this machine scan the same folder, so a new photo is read and paid twice unless one side has `PHOTO_READ_LIMIT_USD=0`. **Zalo works on the link (24/12):** bot "Bot Tay Ga Hoàng Gia", webhook set, the user connected their own Zalo and the first real report arrived (1 of 1 sent). The daily message was still switched off when last looked at (one time, 08:30). **Still to learn:** does the bot reach a person who has not written to it for 2–3 days? Do not use the same token on a local machine: with a webhook set, `getUpdates` does not work. `pnpm cloud:copy` and `cloud:reset` remove the receivers. **Boxes that lost what was entered (24/12, fixed on this machine, not on the link until pushed):** a send time picked and then clicked away (`look/TimeBox.tsx` is now the one time box); days typed as 5/12/2026 (`DAY_FORMATS` in `text.ts`, use it for every day box); date and time in "Sửa" of an attendance row, and a day without a time (00:00) is refused; one day in Lịch nghỉ; `1.234` in Chỉ tiêu KPI was read as 1,234; a click beside a window no longer closes it (`theme.tsx`, only Tìm kiếm and side drawers still do). Checked in Chrome with made-up data: `.dev-tools/app/{send-time,rule-time,lost-input,lost-input2}.mjs`. Trợ lý AI has the user's OpenAI key, $2 a month, **and now sends real numbers of one page to OpenAI.**
- **Checked 24/12 in Chrome, reading only:** straight in, 14 pages without an error, `?dev=true`. **Not tried there:** a typed login, Trợ lý AI, saving, uploading. **Not known yet:** whether the user has sent the link, and the real monthly cost ($5–6 is a guess; look at Railway → Usage after a few days).
- **Later, before real use (user: demo first):** another Railway project with its own database, normal login, backups. Railway Pro ($20, scheduled backups; Hobby has none) or Neon. Neon's free plan does not fit: the Zalo clock asks the database every 30 seconds, so it never sleeps.

**Can a person who is not technical use it alone? (24/12): checked and fixed, not committed.** Plan `plans/2026-12-24-ux-review.md` (every task, every finding, which task checked which page).

- **How:** the real web app with a made-up API that keeps its data in memory (`.dev-tools/app/ux/`: `node server.mjs`, then `node do.mjs <name> start <task> [phone]`), and helpers who saw only pictures. They are AI, **not real people**: the first hour with the client's kế toán will still show new things.
- **Fixed, screen only:** calendars on a phone (they were cut or made the page wider), the Drive link on a phone, no network says so in Vietnamese, a wrong attendance file is called wrong, photos nobody could read are named on Duyệt sổ thu, Quy tắc has no start date filled in and shows "Sắp tới", the message for a new account has the web address.
- **The four questions at the end of that plan: answered A by the user (24/12), built, not committed.** Plan `plans/2026-12-24-four-answers.md`. No migration; how revenue and attendance are counted did not change.
  - **Move a person from a coming day** (Chi nhánh, nhân sự → Sửa): until that day every page keeps the old branch and says "Từ … chuyển sang CNxx"; **Huỷ lịch chuyển** takes it back.
    In code: `core.staff.branch_id` can now be a branch of the future. **Never read it as "the branch now"**: use `apps/api/src/catalog/branch-on.ts` (`branchOn`, `staffOn`).
  - **Delete a rule that has not started** (Quy tắc chấm công → Xoá). One that has started stays.
  - **A page sent twice** names the day and time of the other page and opens it.
  - **A removed hóa đơn** can be opened again (end of Duyệt sổ thu → Hóa đơn đã bỏ). It waits; only a person joins it to a line, the nightly job never does.
- **Left for later (user, 24/12): taking back a wrong attendance file.** Today a file that was uploaded by mistake cannot be undone on screen. Not planned yet.

**The rest, in this order** (point 1 and lower were written 23/12):

0.  **Two roles only: Chủ công ty and Kế toán (user, 24/12; replaces the role trưởng cửa hàng everywhere below).** Plan `plans/2026-12-24-two-roles-accountant.md`, **approved 24/12.** The Kế toán works for all 22 branches and approves the sổ thu.

- **All 7 steps built (24/12), committed (`f0689a3`) and pushed.** API rights, no store limit any more, web, Duyệt sổ thu and Nhập chấm công for 22 branches, documents. Tests, lint, build and Chrome with faked answers (both roles, computer and phone) pass. Migration `20261231000000_accountant_role` was run by the user on this machine: `cn01` is locked. The user checked `ketoan` against the real API: all 22 branches, 403 on every owner part.
- **Still to do by the user: look at the screens as `ketoan`** (only seen by Claude in Chrome with faked answers; pictures in `.dev-tools/app/shots/ketoan/`, not in git).
- **Duyệt sổ thu now:** every waiting page is in the list, however old, plus the newest 300 done ones; pick list of branches (`#/ledger?branch=CN07`); **Trang chờ duyệt tiếp theo ›** when nothing waits on a page. **Nhập chấm công:** missing branches by code, 25 files a page; waiting rows on Tổng quan and Chấm công are counted in the DB (`GET /errors/counts` → `rows`).
- **Must be done before real numbers are used (user, 24/12): KPI targets into the DB.** Today they are saved in each browser, so the Kế toán sees the sample targets, not the ones the owner typed.
- **First real attendance data from the client (25/12): a month grid, not punches** (one row per person, one mark per day: 1, 0,5, OFF, another branch; October, branches 394 and 398). Plan `plans/2026-12-25-month-grid-upload.md`. **Parts A and B built 25/12, not committed.** A: days off and half days in the summary, the pages, Zalo and Trợ lý AI. B: Nhập chấm công recognises the grid by itself (any sheet of the workbook), asks only what it does not know (branch names, rows without a code, a code the staff list has at another branch), then **Lưu bảng công** (`POST /uploads/month`, Owner and Kế toán). A month sent again is replaced after a yes. Read without saving, the client's file gives 12 people, 211,5 công, 15 OFF, 50 days at another branch, 1 late, as counted by hand. **One migration for both parts, `20270101000000_day_mark`: not run on any machine yet, run it before starting the new code** (`pnpm --filter api db:migrate`), else Chấm công, Tổng quan, attendance uploads and the Zalo message fail. Not tried yet: a real save, because of that migration; try it with `apps/api/test/fixtures/month-grid.xlsx` (made up) after a backup or before a `demo:reset`. To correct a day: change the Excel file and send it again (typing by hand: `plans/2026-12-25-fill-attendance-by-hand.md`, on hold). **The upload also saves the employees, and there is a report of the month (built 25/12, not committed)**, plan `plans/2026-12-25-grid-people-and-month-report.md`: unknown rows are typed in the review (name; code may be empty → temporary `TAM001`, the only kind of code that can be changed later in Chi nhánh, nhân sự); a move to another branch only when ticked; **Chấm công → Tháng** (`GET /dashboard/month`, Owner and Kế toán, Xuất Excel). Walked through again 25/12 and made easier (7 points in the plan: no second person when a file is sent again, a question before unsaved answers are lost, one total, guessed branches, next sheet). **Rule from the user: helping at another branch for some days never changes the own branch; those days count and the branch is named.** The client's workbook has no names: ask for a staff list (code, name, branch). Ask the client: who fills in the grid and when, is there a staff code that never changes, one file for all branches or one each. **Never save the client's file into the sample DB: the same staff codes are other people there.**
- **Uploading many attendance files at once: ON HOLD until real data comes (user, 24/12).** Not known yet: does the client's machine give **one file for the whole company** or **one file per store** (22 a day for one Kế toán)? The user will send the real files when they have them; do not build it before that.
  **When they arrive:** look at how many files there are for one day, the columns, the staff codes and the in/out words. One file → nothing to build. One per store → build "pick many files at once" (part 5 of the plan above, question 3).
  0a. **Upload sổ thu and hóa đơn photos by hand (user, 24/12): built, committed (`c005e3e`).** Plan `plans/2026-12-24-upload-photos-by-hand.md`. Duyệt sổ thu → **Tải ảnh lên**: pick the branch, many photos at once, the app sorts and reads them as usual; a list says what became of each. Also for the Kế toán.
- **Migrations** `20261227000000_photo_upload` and `20261228000000_page_by_hand` (both only add): **run on this machine 24/12**; other machines: `pnpm --filter api db:migrate`. **Until then** Duyệt sổ thu, Kết nối phần mềm, reading and showing photos give an error with the new code. Then try one photo; that is the first real run of this road (it costs a few cents at OpenAI).
- **Purpose (user, 24/12): only a backup for incidents.** The main way stays automatic (Drive, 00:30 and 7:00). Do not build it out into a second daily way of working.
- **Warning when the automatic way is broken (24/12):** one line on Tổng quan and Duyệt sổ thu, only then: which branches and since when, or why photos are not read; its button opens the upload (`GET /ledger/health`). Both roles have **Quét lại** there.
- **Scan history, one retry, catch-up (user, 24/12):** plan `plans/2026-12-24-scan-history.md`. Kết nối phần mềm → Thư mục ảnh → **Lịch sử quét ảnh**, 14 days, with the reason under each error; "Quét ngay" there and on the card. Drive: the branches that failed are tried once more (2 minutes later, 5 seconds for the button). OpenAI: what was lost is asked once more after 30 seconds. The server was off at 00:30 / 7:00: it scans once by itself when it is back, **so starting the API on any machine with a Drive key can now scan and read (OpenAI cost) at once, at most once per planned time**. Migration `20261229000000_photo_scan`: **run on this machine 24/12**, and the first real scan caught up for 07:00 by itself at 10:57 (1 folder, no new photos). Other machines: `pnpm --filter api db:migrate`; until then Kết nối phần mềm → photos gives an error, "Quét ngay" fails and the clock does not scan.
- **Nhật ký hệ thống, for the developer (user, 24/12):** plan `plans/2026-12-24-system-log.md`. `#/log`, owner only, in the menu under Thiết lập (user, 24/12: too hidden before). Is it well now, errors (same bug = one line, one code), who changed what with old → new values, changes in the 30 minutes before an error, "Chép cho dev". The person who hits an error sees a code `HG-XXXX` instead of "Internal server error"; a page that crashes shows a code instead of a white screen.
  **A new route that is not a GET needs a sentence in `apps/api/src/log/actions.ts`** (a test fails otherwise). New work of a clock: `logs?.problem('job', e, { route })`.
  Migration `20261230000000_system_log`: run on this machine 24/12; other machines `pnpm --filter api db:migrate`. Until then everything works, but nothing is logged and `#/log` shows errors.
- **"Quét chi nhánh này" per branch (user, 25/12; the old "Quét ngay" is now called "Quét tất cả chi nhánh"):** in the branch table of Thư mục ảnh, owner only (`POST /photos/folders/:branchId/scan`). Looks for, reads and compares only that branch. Not in the scan history, or the planned scan of all branches would seem done. Not seen in a browser yet. After either button the message also says how many photos were not taken and why ("5 ảnh bị trùng với ảnh đã gửi ở CN21, nên không nhận.": the same file is taken once, over all branches).
- Uploaded pictures are in our database (`raw.photo_file`), not on Drive. A Drive outage no longer stops the reading of uploaded photos, and 00:30 / 7:00 read them also without a Drive key.
- **Gõ tay sổ thu, for when OpenAI is the part that fails:** plan `plans/2026-12-24-type-ledger-page-by-hand.md`. In the same list, under a photo that was not read (also one from Drive). A person types the lines next to the photo; each counts when saved and is logged. That photo is not read any more, and another photo of the same page adds nothing by itself (next point).
- **The same page twice (user, 24/12: keep it simple):** plan `plans/2026-12-24-same-page-twice.md`. Compared line by line: the same lines are left out by the app ("Trùng, đã bỏ qua"), only new ones wait, another amount asks **Dùng số mới / Giữ số cũ**, another day asks **Bỏ cả trang**. This also fixes money that was counted twice before: a photo from noon plus the full page in the evening, and a page whose day was misread. Pages counted before this change are not looked at again.
- **Not covered:** typing a hóa đơn, or adding a line the software missed on a page it read itself.
  0b. **Zalo message with names, and the month so far (client, 24/12): built, committed.** Plan `plans/2026-12-24-morning-message.md`. Kinh doanh opens the comparison on **Tháng** (it was 7 ngày); the rule 1→4 against 1→4 was there already.
- **Open (24/12), ask the user:** leaving out the line "Chưa đủ sổ thu tháng trước để so sánh" when last month has too little was committed (`d72bfb9`) and taken back one minute later (`61fb2d0`). **The code still shows the line**; `docs/demo-script.md` says it does not.
- **Checked:** tests, lint, build, Chrome with faked answers, and the text written from the local DB (read only). Sent to the real Zalo from the link on 24/12 (arrived), but the % line never seen with real rows (last month is not loaded here).
- **Ask the client:** can the machine send punches **before 9:00** (without that the morning message has no names), and do people have days off or later shifts (they would be called absent)?
- The hours saved in this DB are still 08:30 and 18:00, switched off; 09:00 is only the start value for a new DB. The user sets 09:00 on the page.

1. ~~Commit and push~~ **Done 23/12**: everything is in `master`.
   On the other machine after pulling: `pnpm install`, `pnpm --filter api db:migrate`, `PORT=3100` and the keys in `apps/api/.env` (`docs/setup.md`).
2. **User: try Trợ lý AI in the real app** (reload first): the 4 ready questions, then "CN10 dạo này bán thế nào?" for the columns. Compare with Kinh doanh and Chấm công. Wrong answer → give Claude the question **and** the answer, the app does not keep the text.
   This DB has one real sổ thu page (10/10/2026: 1 line approved, 16 waiting), so its totals can go to OpenAI; `pnpm demo:reset` removes it. The older sample days are not loaded here, so month, quarter and year cannot be compared before a reset.
3. **User: send the data request to the client** (next point) and ask the open questions: photos and revenue to an AI company abroad, reading cost, KPI wanted or not, salary formula, the branch "Âu Cơ".
4. **Claude, small:** the two scripts are fixed (24/12, `/errors/counts` → `rows`; not run since). Not started: the line about "Chỉnh bố cục" at the end of `scripts/demo-reset.sh` (that button is gone). Needed before the rehearsal.
5. **User: rehearse demo 2**: `node scripts/rehearse.mjs --run` after point 4, then one full run with the hand-written papers (`docs/demo-papers.md`).
6. **Later, waits for the client:** tính lương (the biggest gap to the competitor), fetching attendance from their API, real KPI targets in the DB (then "chưa đạt chỉ tiêu" in the chat), old revenue.

**Details of 23/12:**

- **Real data asked from the client (message written with the user 23/12; the user sends it, not confirmed as sent yet).** Three parts:
  1. **Photos, the most important part:** sổ thu **and** all hóa đơn of the **same branch and the same day** (user: must match, else nothing can be compared). One day per branch, one branch per brand; examples in the message: 394 Nguyễn Chí Thanh 20/12, 51 Nguyễn Hữu Cầu 20/12, 398 Lê Quang Định 22/12/2026. Branches are named by **address**, because CN numbers on the paper differ from the app.
     How to send: **one Drive folder per branch (required)**, both papers together, many days in one folder is fine, no subfolder per day (the scan does not read those, `photos.service.ts`).
  2. **Chấm công:** does their machine have an API? Yes → docs and account. No → the 11/2026 file of 1–2 branches, to start with.
     **Direction (user, 23/12): both ways side by side,** automatic sync from their API if there is one, and file upload always kept. Built today: file upload, and `POST /ingest/attendance` (their software **sends** to us, with a key). **Not built:** our app **fetching** from their API on a timer; needs their API docs first, then a plan.
  3. **Lương:** payroll 11/2026 of the **same** branches as part 2, all job types, plus the formula (base, commission, bonus, late fines, leave). Names may be hidden, staff codes kept.
  - Left out of the message by the user, so **still to ask before real photos go into a linked folder:** may they go to an AI company abroad (they show phones and plates)? The app sends them to OpenAI by itself at 00:30 and 7:00.
  - When it arrives: photos → the matching trial (0c below); attendance file → check columns, staff codes and in/out words; payroll → a plan for tính lương (nothing built).
- **Trợ lý AI is built (user, 23/12: "ok làm luôn"), with charts, committed (`8ff5150`).** Plans `plans/2026-12-23-ai-assistant.md`, `plans/2026-12-23-ai-assistant-charts.md`. Migrated on the user's machine 23/12.
  - **Trials with the real AI, sample data:** 26 questions, no wrong number; the chart was right in 24, the other 2 fixed and tried again (7 of 7). The whole list was **not** run again after that last change. Spent about $0.90 of the $1 the user allowed: **ask before another trial.** Script: `.dev-tools/assistant/trial.mjs gpt-6.2-sol <run> [question numbers]` (not in git).
  - Chat ideas not built: customers and repair history (needs the client's OK), saved chats.
  - **KPI in the chat** ("13/23 chưa đạt chỉ tiêu", as the competitor shows) is not possible yet: targets are sample numbers in the browser. Real targets in the DB first; the bar list is ready for them.
  - **Ask the client** (with the photo question): may revenue per branch and staff codes go to an AI company abroad? Before that, sample data only. On a machine with real sổ thu pages, their money is part of the answers, so it is sent too.
  - The idea came from a **competitor's demo** for the same client: there revenue, profit and customers are "Coming soon", salary and an AI chat are shown. **Salary is what we still lack.** It lists 23 branches and one called "Âu Cơ", not in our 22: ask the client. Do not copy their look.
- **Bug found 23/12, fixed 24/12:** `scripts/rehearse.mjs` and `scripts/try-saves.mjs` read `attendance` from `GET /errors/counts`; they now read `rows` (the waiting rows, 165 after a reset, so the expected values stay). Neither script has been run since the fix.
- **Shorter menu (user, 23/12):** only what the client asked for. Owner: Xem (4) · Làm mỗi ngày (2) · Thiết lập, closed (6; 7 since 24/12, when Thông báo came back). Roles unchanged.
- **Chỉ tiêu KPI cut to one table (user, 23/12):** plan `2026-12-23-simple-kpi-targets.md`, done.
- **"Làm mỗi ngày" cut to two pages (user, 23/12):** plan `2026-12-23-simple-daily-work.md`, done. Cần xử lý is a part of Nhập chấm công (`#/errors` still leads there); the menu number counts **answers** (38 after a reset), not rows (165): `GET /errors/counts` → `answers`.
  Duyệt sổ thu has one button "Duyệt N dòng đọc rõ" = lines that only wait for the day and / or a missing hóa đơn photo (user agreed to approve those without the photo) and / or a missing phone (user, 24/12: the money counts, no customer is made; with a phone as before). No total on the page is normal (user, 24/12: the branches do not write one): no reminder, and the lines can be approved together. A total that is written but does not add up is still shown and still holds the lines back; lines that need a look come first and the next one opens by itself.
- **Same plate, other phone (user, 23/12):** plan `2026-12-23-same-plate-other-phone.md`, done. Asked about only when the phone differs from the known one in 1 or 2 digits, with the old number shown; the customer page links to other customers with the same plate digits. One customer per phone, nothing is joined ("Gộp khách" only if the client asks).
- **So với kỳ trước (client, 23/12):** plan `2026-12-23-compare-periods.md`, done. A card on Kinh doanh and in the branch drawer: last 3 days, 7 days, month, quarter, year against the one before (`GET /sales/compare?date=`). Same number of days, and only the days a branch has a sổ thu for in both; under half matched = no %. Older sample days: `packages/seed/out/sales-history.sql` (from 01/01 of last year), loaded by `pnpm demo:reset` or alone. Without old numbers a real month row needs about 2 months of sổ thu, a quarter row about 6, a year row about 2 years.
- **Month against the month before, on top of Kinh doanh and Tổng quan (user, 23/12):** done, committed on `feat/new-feature`. Under the month's revenue: ▲/▼ %, the same days of last month and the difference (`sales/MonthBefore.tsx`). Same numbers and rules as the tab "Tháng" of "So với kỳ trước"; ends on the newest day that is over, not today. Web 116 tests, lint and build clean; both pages seen in Chrome with faked answers (1440, 1024, phone). No API change, no migration.
- **Khách hàng has a column Loại xe (user, 23/12):** `bikes` in `GET /customers`, same order as `plates`, one bike per line.
- **Duyệt sổ thu shows money in full đồng (user, 23/12):** 3.229.000, not 3.229. Typing it as on the paper still works: under 10.000 or not a whole thousand is taken as thousands (`fullDong` in `ledger/ledger.ts`). Only 10000, 11000 … stay as typed. Nothing changed in the DB or the API.
- **The card "So với kỳ trước" has no fixed name any more (user, 23/12: read as "last month").** Its title follows the tab: "7 ngày gần nhất so với 7 ngày trước đó", "Tháng này so với cùng kỳ tháng trước" … (`PERIOD_NAME.title` in `sales/compare.ts`). Older notes here still use the old name. The column Từng ngày in the branch list is gone (user, 23/12).
- **One page per branch in Kinh doanh (user, 23/12):** done, on branch `feat/new-feature`; plan `plans/2026-12-23-branch-sales-page.md`. `#/sales?branch=CN10&month=2026-11` (`BranchSalesPage.tsx`) replaces the drawer: any month, against the month before and the same month last year, by day, by 12 months, the hóa đơn (look only, search, items, photo), "Xuất Excel". API `GET /sales/branch/:code`, `/months`, `/bills` (`sales/branch.service.ts`), owner only, reads only, no migration. **Other machines: `pnpm install`** (`fflate` is now a direct package of web). Old sample days hold one total a day (work "Số mẫu cộng cả ngày"): visits show "–". Seen in Chrome with real numbers from the local DB and a faked login (1440, 1024 light, phone); the Excel file was read back. A hóa đơn photo was not opened there.
- **Two small fixes around the photos (user, 23/12):** done, committed on `feat/new-feature`. (1) A Drive folder that is not shared is refused with "Link chưa được chia sẻ" when saving the link, and named after Quét ngay (Google lists such a folder as empty, so it used to be accepted; `drive.ts` now asks for the folder itself first; tried against the real Drive, read-only). (2) Duyệt sổ thu appears in the menu, with its number, without a reload (`todo.ts`, `PhotosCard.tsx`). API 342 passed + 2 skipped, web 116, lint and web build clean.
  (Removed 24/12, see START HERE.) On the user's machine: CN01 has a folder and 3 real photos were read 23/12 (1 sổ thu page, 17 lines waiting, dated 10/10/2026; 2 hóa đơn of 18/12, not matched).
- **New look built into the whole app (user, 23/12: "làm thẳng vào app"), waiting for the user's look.** Plan `plans/2026-12-23-new-look-in-app.md`, all steps done; the "Look" part above has the rules. Everybody: `pnpm install` after pulling (two libraries out, one font in). No migration. Found on the way and fixed: "Trễ nhiều nhất" lost people of a small brand (it was cut to 50 before the brand filter; Sài Gòn Tay Ga showed 3 of 6). `docs/demo-screenshots/` still shows the old look.
- _Before that, drawings only:_ `.dev-tools/preview/kinh-doanh-v4.html` (not in git; sample numbers), made from the user's own design rules; the user said ok to it. The charts of Chấm công in the same look: `.dev-tools/preview/cham-cong-v4.html`, not in git. History of the drawings: `plans/2026-12-23-compare-chart.md`. The 10% level for "Chậm nhiều" is a guess, ask the client.
- **Old revenue, backfill LATER (user, 23/12): the client has no Excel, only photos of the old sổ thu.** Nothing planned or built; find a way later. What is known from the code and the papers:
  - The comparison needs only **one total per branch and day**, and each sổ thu page has its totals at the foot (Tổng thu, CK). So a first idea, **not tried**: read only the foot of each old page, a person checks, one total is saved per day. Far less to read and check than every line. It gives no customers and no repair history; that needs every line read.
  - The normal Drive scan does not fit as it is: since 26/12 a page up to 180 days old counts by itself when both readings say the same day (before, more than 7 days waited), so **old pages put into the folders would change past revenue without a person looking**, and all the hóa đơn would be read too, against the monthly limit (`PHOTO_READ_LIMIT_USD`, $10 if not set).
  - Totals per day would sit in the same tables as the sample days (`sales-history.sql`, one line per day). Take the sample days out before real numbers go in, and make sure a day is never counted twice (a total and its lines).
  - Ask the client: from which month are the old pages or photos kept, for all 22 branches, already photographed or still in the books, and how far back is it worth it?
- **Committed 23/12 (`8ff5150`):** the menu, KPI, daily-work, same-plate, compare, new-look and Trợ lý AI changes of 23/12, and `docs/he-thong.html`. Everything before (`a26013f`) is committed and pushed. One migration: `20261226000000_assistant`.
  (One Drive folder, Khách hàng, demo 2 steps and Sửa hóa đơn are **in** `a26013f`.)
  To ask the client: are KPI targets wanted at all (today made-up numbers in Kinh doanh and Tổng quan), which reports, the salary formula.
- **One Drive folder per branch, the app sorts the photos itself (user, 23/12):** plan `plans/2026-12-23-one-photo-folder.md`, **built 23/12, committed (`a26013f`)**. Needs migration `20261225000000_one_photo_folder` (`pnpm --filter api db:migrate`, the user runs it);
  done on the user's machine 23/12; other machines still need it. **First real run 23/12: 8 of 8 photos sorted right, 17 lines, totals equal the paper (32.665), $0.15 in all, sorting under $0.001.**
- **Drive now (23/12):** CN01 is linked to `hoang_gia_report/CN1`; the 8 real photos of 22/12 lie directly in it, no subfolders. **After the migration the next scan reads them (also 00:30 and 7:00)**, so move them out of `CN1` before the demo.
- **The API is on port 3100 since 23/12** (3000 clashed with another project). On a machine set up before: change `PORT=3000` to `PORT=3100` in `apps/api/.env`.
- **New machine for the photos:** the keys, the DB and `.dev-tools/` are not in git. Steps: `docs/setup.md`, last section. Its DB starts empty: paste the
  CN01 folder link again; the 8 photos are read again (about $0.14).
- **User: test a line that has a hóa đơn.** A made-up page `so_thu_thu_nghiem_18-12.jpg` (in Downloads on the home computer, customer data, not in git)
  goes into the branch's Drive folder, then "Quét ngay". Expected from the rules (the picture was not read by the AI yet): page 18/12/2026, rows 1, 2, 3, 5
  Confirm + 4 customers, row 4 (plate 07083) Draft "Khác số tiền trên hóa đơn (2.020)" with the photo link. **Only until 25/12** (page day at most 7 days old).
- **First real saves checked 23/12 (read-only):** one hóa đơn corrected ("Sửa hóa đơn") and one line of the page 10/10 approved: line, customer, bike and log all right. The user's test data, gone at the next reset.
- **"Sửa hóa đơn" (item names, prices, notes) is built 23/12**, a corrected price never approves a line by itself (reason `bill_edited`); an item the AI missed cannot be added, plan `plans/2026-12-23-edit-bill-text.md`. Still open: a sổ thu row the AI missed completely cannot be added by hand.
- **"Sửa hóa đơn" also takes the day and the plate (user, 24/12):** plan `plans/2026-12-24-edit-bill-date-plate.md`, **built, not committed, not tried by the user yet**, no migration. Why: 3 real hóa đơn of 21/12 were read as 24/02/2026, 11/12/2016 and no date.
  A corrected hóa đơn still never approves a line, and the nightly job keeps the correction. A new hóa đơn dated after its upload or more than 7 days before (`LATE_DAYS`) is read once more (about $0.015); still odd = day left empty, "Không đọc chắc ngày hóa đơn" (`bill_date_unsure`). The note under small photos was built and taken out again (user, 24/12).
  **Matching lines count by themselves (user, 24/12):** plan `plans/2026-12-24-auto-approve-matching-lines.md`, **built, not committed.** **Tried for real 24/12 (22:33): right.** 4 photos of CN01, 21/12: the day was read from the page, lines 1 and 3 counted by themselves (1.410.000 đ), line 2 waits (950.000 against 750.000), day and plate filled in on the hóa đơn. $0.04 in all. Picking "Ngày của trang" runs the rule at once ("N dòng khớp hóa đơn đã tự được tính"). Waiting lines of the last 14 days are compared again at **every scan** (00:30, 7:00, Quét ngay), also without a new photo and without a new reading (user, 24/12); what a person settled stays.
  **Misreadings are corrected from the other paper (user, 24/12):** plan `plans/2026-12-24-match-and-correct-misreadings.md`, **built, not committed**, right on the real readings of 21/12 (in memory only).
  **Sorting (24/12):** a sổ thu in a plain notebook, its title written by hand, was asked about; now the AI's answer "sổ thu" is enough when no printed hóa đơn table is seen (`sortedKind`). The question to the AI did not change.
  **Sorting (user, 26/12):** a photo with the title "SỔ THU", or without the printed table of a hóa đơn, is a sổ thu, also when the AI says "other" (photos 7 and 28 were real sổ thu). Answers that contradict each other are asked about **on Duyệt sổ thu** ("Ảnh chưa rõ loại"), no longer in Kết nối phần mềm, and count in the menu number. Read as a sổ thu only by this guess and no line found = also asked there, no empty page is made. Plan `plans/2026-12-26-not-a-bill-is-a-ledger.md`, **built, not committed**, no migration.
  **Next:** ask CN01 about line 2 (200.000 more than the hóa đơn); count for a week how many lines still wait; ask the client if the branches can write the day (and the total) on the page.
  Changing the day of a page now also refreshes "Khác ngày trên hóa đơn". Not proven: that small photos are the cause of the misreadings (no paid trial, user's choice).
- Both reset scripts now also empty `core.customer` and load a sample sổ thu (`packages/seed/src/sales.ts`): from the 1st to yesterday, CN01 and CN02 without yesterday.
  A reset also takes away the Drive folder links and the photos already read: paste the links again; reading costs again.
- A hóa đơn removed with "Bỏ" can be opened again since 24/12 ("Hóa đơn đã bỏ" on Duyệt sổ thu).
- **Next work (user, 23/12): demo 2 = hóa đơn, kinh doanh, khách hàng, with the photo reading shown.** Plan `plans/2026-12-23-demo-customers-sales.md`, **all
  steps written 23/12, committed (`a26013f`)**. Demo script section 8b, papers to copy by hand `docs/demo-papers.md`. **A real save in Khách hàng worked 24/12, on a copy of the DB. Not tried yet, needs the user:** `pnpm demo:reset`
  with the new sample file (checked only with EXPLAIN on the real tables), the keys on the demo machine, one full run with the hand-written papers. Shown on the user's machine; photos only, no typing of hóa đơn. The client's whole list (meeting 22/12): chấm công, tính lương, kinh doanh + hóa đơn, khách hàng with repair history, báo cáo. No fixed date.
- **Photo reading cost: ON HOLD, waiting for the client (user, 23/12).** The user first asks whether the client accepts the cost; do not build or test before that.
  Direction if yes, nothing built or tested: sổ thu: **gpt-6.2-sol**, twice. Hóa đơn: **gpt-6-luna** first, checked by code against the
  sổ thu; only those that do not match are read again by gpt-6.2-sol, then the Kế toán. Overnight batch. 17,000 photos a month: about $43–66 for reading if
  10–30% are read again (a guess), $53–81 with the app online; the strong model for everything would be ~$137. Details, fallback and rejected ideas (own machine, DeepSeek): the plan, "Cheaper reading".
  **Small trial 24/12:** gpt-6-luna on the 7 real hóa đơn: 0 of 7 linked without a warning (gpt-6.2-sol 6 of 7), so all would be read again. **The cheap model first does not look worth it**; the half-price overnight batch does (~$270 → ~$137), not built. gpt-6.1-terra tried too: 2 of 7 linked, only 25% cheaper a hóa đơn, so **gpt-6.2-sol stays**. Claude Sonnet 5.6 reads about as well (5 of 7 linked, plates 6 of 7 against 5) but costs about twice as much a hóa đơn: the spare choice, not in the app. The $43–66 and "$100 a month" below are therefore in doubt: decide before telling the client. Table in the plan.
  **Tell the client (user, 23/12):** AI reading about **$100 a month** for 22 branches at ~17,000 photos, more or less with the number and quality of the photos; running
  the app is separate ($10–15, not checked again). Confirmed after a trial, not a fixed price. $100 is the estimate ($43–66) plus room: it is reached at
  about 60% second reads, or about 25,000 photos at 30–40%. It only holds with the two-model way (today's code: about $270).
  **Ask the client:** is that cost OK; sổ thu pages and hóa đơn a day; is seeing the old photo enough; may photos go to an AI company abroad.
  - _Yes_ → about 3 days of real photos of one branch (same-day sổ thu + all hóa đơn) → trial script → detailed plan → build.
  - _Too expensive, seeing the photo is enough_ → link photos by the printed hóa đơn number: about $30–35 a month in total, not tested.
  - _No AI cost at all_ → typing in the app (next point).
- **Other ways without AI reading (answer given 23/12)**, kept in case the client refuses the cost:
  1. _Typing in the app_ (suggested if no AI): staff enter plate, phone, job and amount per payment and attach the hóa đơn photo as proof. No reading cost,
     right item names. Tables, customers and the review page stay; to build: an entry form and photo upload.
  2. _Excel upload_: no reading cost, but wrong columns are easy and photos are hard to attach.
  3. _Ordinary OCR_: usually weak on handwriting; **not tried** on our photos.
  4. _AI as built today_ (strong model for everything): about $250 a month for 22 branches × 25 photos a day, about $130 with the overnight batch (not built).
     A mix is possible: some branches type, the others send photos.
     **Ask the client:** can the person taking the money type it on a phone **instead of** the paper book? Doing both would likely be skipped.
     Not yet in `docs/meeting-questions.md` (offered to the user, no answer yet).

**Older points (20–22/12), newest first:**

0. **User: `node scripts/rehearse.mjs --run`** before the demo: resets, imports the 21/12 file, checks the script's numbers, resets again.
1. **Người dùng is built (22/12).** Migrated and logged in by the user. Committed and pushed.
   To confirm with the client: same code at two stores; people who help at another store. **Thông báo is built (22/12)**: migrated; user makes the bot, puts the token in `apps/api/.env`, restarts the API, tries "Thêm người nhận" and "Gửi thử ngay"; about two days later again without writing to the bot. Next: go online (`docs/deploy.md`). The company has **no Zalo OA** yet
   (user, 22/12); the Zalo Bot trial needs only a personal Zalo account.
2. **User (22/12): look at the simple flow** (Nhập chấm công, Cần xử lý), best with someone who has never seen the app. Maybe later:
   "Huỷ lần nhập này" (a wrong file cannot be taken back today).
3. **User (22/12): review Chi nhánh, nhân sự + Kết nối phần mềm.** Migration done, real saves
   all right (`scripts/try-saves.mjs`). Left: look at the pages, `pnpm demo:reset` (the try changed the numbers), commit. Later ideas: import the staff list from Excel, change history.

4. **User (22/12): review the Excel upload.** `pnpm install`, restart the API, try an .xlsx in Tải file lên, then
   `pnpm demo:reset` before the demo. Design doc updated 22/12: no Claude API for summaries, no n8n (cron in the backend
   sends messages from a fixed template), section "Định dạng file khi gửi tay". Not built: the cron.

0a. **User (22/12): review the Chấm công lists** (click each card, sort the branch table). Ideas left for after the demo:
split "Cần chú ý" into today / repeated, remove repeated date and status blocks, group Lỗi dữ liệu by cause, Excel
export, leave with / without permission (needs the client's answer, question 17). 0. **User (21/12 evening): review Lịch nghỉ chi nhánh.** `pnpm db:up` → `pnpm --filter api db:migrate` → `pnpm -r test`
(the closure SQL tests only run with the DB) → try the page. Decide whether it goes in the demo.
Meeting prep: `docs/meeting-questions.md` (39 questions, by area); client requirements doc read 21/12
(https://claude.ai/artifact/APcehFod2RgnTGeTdHPsST — Claude skills + Google Drive plan; we steer to the web, see questions 1, 27–30).

0b. **User: Zalo report trial.** Finish the verification step in Zalo, create the bot, then follow "Trial steps" in
"Zalo report trial" above. Tell Claude the result (line breaks OK? second send after two days OK?) → then a plan.
Ask at the demo: does the company already have a verified Zalo OA (`docs/meeting-questions.md` question 26)?

0c. **User: get real photos** of one branch, sổ thu + all hóa đơn of the same day, into the Drive test folder → then the matching trial.
Plan `plans/2026-12-22-ledger-photos-to-customers.md`.

1. **Decided 2026-12-20: keep running locally** (other machines use "Steps to start"). **New 24/12:
   the client wants to open it any time (24/12): Railway only, one service for web + API and one Postgres**, sample data. **Online since 24/12: see "Demo link" at the top of Việc tiếp theo.**
2. User: look at the new look of 23/12 in the browser with real data (checked so far only with faked answers).
3. After the demo, from the client's answers: shifts / rotating days off per person, opening hours, KPI per branch or per seller (→ maybe rename
   "Chỉ tiêu doanh thu"), meaning of "Vấn đề".
4. Next modules (Báo cáo chi nhánh, Vấn đề…) only when the user asks.
