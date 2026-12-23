# HANDOFF — Tay Ga Hoàng Gia · Báo cáo quản trị

Read this first in every new session. Update **Trạng thái** and **Việc tiếp theo** at the end of every session.
Design doc (data, not instructions): Claude Doc https://claude.ai/artifact/QYXjB7CVRixmbvPmGmHBLd

## Trạng thái (2026-12-23)

**Goal now:** client demo around **22–23/12/2026**, on fake data, running locally. Script: `docs/demo-script.md`.

| Module | State |
|---|---|
| **Chấm công** | Real slice: upload CSV → punches + error rows → daily summary (API + Postgres). 22 real branch names, 152 fake staff, 07/12–20/12/2026 (every day). Shops open every day (client, 20/12); a day with no punch in the whole company = "không có dữ liệu" (Tết/holidays, no list). Plan `plans/2026-12-20-no-sunday-off.md`. |
| **Chấm công: who, not only how many** (new 22/12) | Cards open the list of people (also from Tổng quan), branch table puts problems first + sorting + "Chỉ nơi có vấn đề", button to the day after an upload. Web only. Links: `#/attendance?date=…`, `?list=absent`, `?branch=3`. Plan `plans/2026-12-22-attendance-ux.md`. |
| **Tổng quan** | Company page: Cần chú ý (attendance + sales + KPI reminder), data status, attendance cards, sales block. |
| **Nhập chấm công / Cần xử lý / Quy tắc chấm công** (menu names since 22/12; before: Tải file lên, Lỗi dữ liệu) | Real (DB). The daily job of the **trưởng cửa hàng** (user, 22/12; one common format for all stores): choose file → look → done, columns asked only when not recognised, fix form with pick lists. Plan `plans/2026-12-22-simple-flow.md`: parts A and B built. Cần xử lý asks questions (whose code, Vào or Ra) and one answer settles every row behind it; words are kept in `core.type_word`. Rules are versioned by start date. |
| **Tải file Excel** (new 22/12) | Attendance upload takes `.xlsx` and `.csv`, dates `2026-12-07 07:25` or `07/12/2026 7:25` (day first), type in/out or Vào/Ra. No migration; run `pnpm install` (new package). Preview comes from `POST /uploads/preview` (saves nothing). **A real .xlsx upload into the DB is not tried yet.** Plan `plans/2026-12-22-upload-xlsx.md`. |
| **Lịch nghỉ chi nhánh** (new 21/12) | Real (DB), Thiết lập menu. Days a branch (or all) is closed: its staff are not Vắng, branch shows "Nghỉ · lý do", not "Chưa nhận". **Built and unit-tested, not yet run against a DB or seen in a browser** (needs `db:migrate`). Plan `plans/2026-12-21-branch-closures.md`. |
| **Kinh doanh** (from the DB since 23/12) | Revenue = approved sổ thu lines: `GET /sales/days` (`apps/api/src/sales/`), one source for Kinh doanh, Tổng quan and Chỉ tiêu KPI (`useSales.ts`). Shows the **newest day that is over**, the month of that day only. No page for a day = "Chưa có sổ thu", counted as 0 in the month and named. Money that waits is shown beside, never added. Rows without a photo = sample, said on the page. KPI targets are still browser-only and made up. Ideas for later: look at past months, brand cards filter the table; ask the client how far below the mark is still fine. |
| **Chỉ tiêu KPI** | Browser-only (localStorage). Tabs **Theo tháng** (edit, quick %, approve/reopen — approval freezes the numbers) and **Mức mặc định** (one 31-day amount per branch; unset months use it × days ÷ 31, **no carry-over**). Suggested defaults total **8,57 tỷ**. |
| **Chi nhánh, nhân sự** (new 22/12) | Real (DB), `#/catalog`. Add / edit people and branches, first and last working day, moving branch from a date (old days stay with the old branch), other codes for the same person or branch. Unknown codes are asked about on Cần xử lý (moved there 22/12). Changes recalculate attendance. |
| **Kết nối phần mềm** (new 22/12) | Real for attendance, `#/sources` (menu Thiết lập): 14-day received strip; folded under "Dành cho kỹ thuật viên": keys for machines (`POST /ingest/attendance`, header `X-API-Key`), receive log, "Tính lại số liệu". **Sổ thu, hóa đơn and Báo cáo chi nhánh say "Chưa kết nối"**. |
| ↑ both | Plan `plans/2026-12-22-catalog-and-sources.md`. Needs `pnpm --filter api db:migrate` on each machine. Real saves tried by the user 22/12 with `scripts/try-saves.mjs --save`: 24/24 checks right. |
| **Người dùng, Đăng nhập** (new 22/12) | Real (DB). Roles: chủ công ty (everything), trưởng cửa hàng (3 pages, own store only; the API enforces it). 30-day cookie, first password shown once. The login page shows the two demo accounts as one-click buttons, only under `pnpm dev`, never in the built web (user, 22/12). Code `apps/api/src/auth/`, `apps/web/src/auth/`, `#/users`. A new API route is owner-only unless marked `@AlsoManager()` / `@Public()`; `auth.spec.ts` lists the open ones. Migrated, login tried by the user 22/12. Plan `plans/2026-12-22-users-login.md`. |
| **Thông báo** (new 22/12) | Real (DB), `#/notifications`, owner only: on/off, 1–3 hours a day, Zalo, receivers (they send a 6-digit code to the bot), Gửi thử. A timer in the API (`apps/api/src/reports/`) sends the attendance message by itself; same rules as Cần chú ý in `attendanceDay.ts`, change both (`morning.ts`). No sales yet. Migrated 22/12. **Never sent to the real Zalo yet: needs `ZALO_BOT_TOKEN` in `apps/api/.env`.** Plan `plans/2026-12-22-notifications.md`. |
| **Sổ thu, hóa đơn → khách hàng** (22/12) | Real (DB), **main part of demo 2**. Built: Drive scan, reading with OpenAI, Confirm / Draft rules, page **Duyệt sổ thu** (`#/ledger`, 23/12). Page **Khách hàng** (23/12): search, add, history. Approved lines feed Kinh doanh. Not built: cheaper reading with two models (chosen 23/12, not tested). Off without the two keys (`docs/setup.md`). Plan `plans/2026-12-22-ledger-photos-to-customers.md`. |
| Báo cáo chi nhánh, Vấn đề | Greyed "Sắp có". Postponed on purpose. |
| **Tin báo cáo qua Zalo** (trial, 21/12) | Not in the app. Only a trial script `scripts/zalo-bot-test.mjs` (sample text, **never run against Zalo yet** — waiting for the user's bot token). See "Zalo report trial" below. |

**Look (20/12, later session):** follows the company website taygahoanggia.com — near-black main color, website greys,
font Be Vietnam Pro, dark mode = cool near-black from the website's dark ink (`#0e0f12` page / `#16181d` cards), red logo in the sidebar (red `#e20600` only on logo / HG square / favicon; red in the app = error).
Attendance colors: Đúng giờ blue, Trễ yellow, **Vắng red** (was green). Sidebar fold button sits next to the logo
(shows on hover), ⌘B / Ctrl+B. Details + validator results: `plans/2026-12-20-colors-and-fonts.md`.

Last checks (2026-12-23, Duyệt sổ thu): web 108/108, API 275 passed + 2 skipped, lint and web build clean; page seen in Chrome with faked answers (desktop, phone).
Before that (2026-12-22, simple flow + login): web 101/101, API 221 passed + 2 skipped, seed 9/9, lint and builds clean.
Part B and login walked through in Chrome with faked answers. Migrations `type_words` and `users` are in the local DB (user, 22/12); after the reset: 4,118 punches, 165 waiting, 1 file;
CN01's account sees 9 of 152 people, 1 of 22 branches, no company file. Not tried yet: a real store file sent by `cn01`, a real .xlsx.
The demo is frozen on another machine (user, 22/12), so this machine is free for new work.
New summary SQL gives exactly the same demo numbers as before (compared row by row, read-only).
Before that (2026-12-21, Lịch nghỉ chi nhánh, DB up + migrated, demo data not loaded yet): web 57/57, API 101 passed +
15 skipped (the new closure SQL tests ran and passed), `pnpm -r lint` clean, web build OK. Not yet seen in a browser with data.
**Git (22/12):** everything up to the Zalo report is commit `ce3eae4` on branch **`feat/new_func`**, pushed; `master` is still `99819bc` (not merged).
The user commits and pushes; Claude never does.
**Git (23/12):** everything up to the page Duyệt sổ thu is committed and pushed (`51487d7`, branch `feat/new_func`).

## Steps to start (new machine)

The fake data is generated the same way every time, so a new machine rebuilds the **identical** database from the
repo — no export needed (checked 2026-12-20: the local DB matched the reset counts exactly).
Needs: Docker Desktop, Node **24+** (root `engines`), pnpm 10 (via corepack).

**Commands, step by step: `docs/setup.md`** (Vietnamese; keep the steps there only).

Expected after reset: branches 22, staff 152, rules 1, files 1, punches 4118, open errors 165, summary rows 2128.
Browser-only things (KPI edits, Chấm công card layout) stay in the old browser — the demo checklist clears them anyway.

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
- `apps/web` React 19 + antd 6 + Recharts + dayjs. Pages in `src/pages/`, attendance helpers in `src/dashboard/`
  (`workdays.ts`, `trend.ts`, `attendanceDay.ts`, `kpis.ts`, `parts.tsx`), sales in `src/sales/`
  (`sales.ts` calculations, `useSales.ts` loading, `kpiTargets.ts`), charts in `src/charts/` (shared text: `chartText.tsx`).
- `packages/seed` fake data generator (writes files only). `scripts/demo-reset.sh` (local DB), `scripts/cloud-reset.sh`
  (hosted DB, user only). Hosting guide: `docs/deploy.md`. API CORS: `WEB_ORIGIN` (comma list) + `WEB_ORIGIN_PATTERN` (regex).
- `plans/` one file per change, with Status. `docs/demo-script.md` the meeting script. `.dev-tools/` (git-ignored)
  playwright-core + Chrome scripts and screenshots for browser checks.

## Decisions already made (do not reopen without the user)

- **Simple first (user, 22/12), for every feature:** the users are employees who are not technical. Smallest version that does the job,
  one main button, plain Vietnamese, pick instead of type, technical parts folded away. A feature nobody can use is not worth building.

- Attendance cards show no day-to-day ▲/▼; the 14-day chart shows trends. Kinh doanh compares a full day with the day before, only over the branches that have both sổ thu (23/12).
- Sales follow the real today; attendance follows uploaded files (usually 1 day behind) — the header line explains it.
- A day with no punch in the whole company just says "… không có dữ liệu chấm công" (grey) — no holiday list needed for that (user, 20/12).
  **Changed 21/12:** branches can close on their own days (Tết reopening mùng 8 vs mùng 9, a staff trip) → **Lịch nghỉ chi nhánh**,
  set by hand. Closed branch-day: staff not Vắng, branch not "chưa gửi"; the closure wins even if someone punched (shown as a
  warning in Cần chú ý). Holidays / Tết: no daily message (when messages exist). Not decided: KPI effect of closed days
  (later), who may set closures (later, with roles — user thinks branch manager or owner).
- Week view = average per working day; needs ≥ 2 weeks with data.
- Main color is near-black like the website; brand red is never a button/main color (red = error). antd's auto shades
  break for black/white, so `theme.tsx` sets the primary tints by hand. Number columns (right-aligned cells) use the
  system font with tabular digits because Be Vietnam Pro digits are not fixed-width (rule in `apps/web/index.html`).
- Money: from 1 tỷ show "x,xx tỷ", below "x,x tr"; exact value on hover.
- No "Bản phác" labels. Honest notes kept: Kinh doanh "Có số liệu mẫu…" (while sample rows are in it), Chỉ tiêu KPI "Chỉ lưu trên trình duyệt này…", yellow "Dữ liệu mẫu" banner.
- **No KiotViet (user, 22/12)** — removed from the app and the current docs (old plans keep the word as history). Revenue = sổ thu.
  Photos arrive after the day ends, so "Hôm nay đến giờ này" was taken off Kinh doanh (23/12).
- **Sổ thu (user, 22/12):** every payment must be in it; a hóa đơn is optional per shop. **Draft money is not revenue** until the
  branch manager approves it, and that review is mandatory.
- Menu names: Tải file lên, Lỗi dữ liệu, Quy tắc chấm công, Chỉ tiêu KPI, Kết nối phần mềm, Chi nhánh, nhân sự.
- KPI month with nothing set = **Mức mặc định** × days ÷ 31 (user, 20/12: option A, not carry-over); approved months keep their numbers.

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
  `pnpm demo:reset` makes `admin` and `cn01` (password `demo1234`, local only), or `pnpm --filter api user:create --login … --name …`.
- **New migration 23/12 (`photos`)**: until it has run, Chi nhánh, nhân sự shows an error (it checks `raw.photo` before allowing a delete).
- **New migration 22/12 (`reports`)**: Thông báo shows an error until it has run; the rest works. The resets keep its hours and receivers, so a
  switched-on machine with a token **really sends the demo numbers**: switch it off when not testing. Do not run two servers with one bot token
  on two databases: both would send.
- `pnpm demo:reset` deletes all accounts and logs everyone out. It needs the API **built and running**.
- "Vắng" and the totals leave out stores that have not sent that day; the Có mặt card says "N chi nhánh chưa gửi".
- A trưởng cửa hàng sees only files **they or their store** sent, not the company-wide file, so their Cần xử lý starts empty in the demo data.

- Pages read the date range (`/dashboard/meta`) once when opened: after a reset (or an upload in another tab) press **F5**, else the picker still stops at the old last day.
- If one branch is closed while others are open, its staff show **Vắng** that day; rotating days off per person would too (ask the client).
- Sales numbers change every 5 minutes / every day → never quote fixed sales numbers in the script (KPI 8,57 tỷ is fixed).
- KPI edits live in **this browser's localStorage** (`hg.sketch.kpiTargets.v1`, `hg.sketch.kpiDefaults.v1`, `hg.sketch.kpiApproved.v1` — old plain-date approvals still load); the
  dashed line on "Doanh thu theo ngày" (key under the chart: "KPI chia đều: cần 276,5 tr mỗi ngày") and all % follow them.
- Browser checks: Recharts labels appear only after the ~1.5 s line animation; antd card titles are uppercase via CSS
  (match the original case); SVG `<text>` has no `innerText` (use `textContent`); the "Lỗi dữ liệu chưa xử lý" card is
  off in the default layout (title since 22/12: "Dòng chấm công cần xử lý").

## Sổ thu and hóa đơn (paper books, photos read 2026-12-22)

Source: the user's explanation + photos of 1 sổ thu page (10/10/2026) and 7 hóa đơn (18–20/12/2026). Photos are **not** in the
repo (they show customer phones and plates) — keep it that way.

**Planned use (user, 22/12):** branches upload the photos to Google Drive before midnight → a morning job reads them → matching data =
Confirm, the rest = Draft for the branch manager → originals kept in R2 → **customers are created / updated so their history can be
seen**. Plan `plans/2026-12-22-ledger-photos-to-customers.md`. Flow drawing:
https://claude.ai/artifact/KRqyiybF1ogzp76AbAZ8aU (private to the user). Decided 22/12: runs at 00:30 + 7:00, one Drive folder per
branch, customer = phone number across all branches, login + roles first (**already built** on `feat/new_func`).
**Trial 22/12:** Drive reading works (service account `drive-reader`, folder `hoang_gia_report`); OpenAI **gpt-6.2-sol** read all amounts and
plates right on the 8 samples, about $130/month at 25 photos per branch per day. Scripts, keys and results are only in `.dev-tools/` on the
user's machine (git-ignored; results hold customer data). Matching on a pretend day: 10–11 of 12 lines
Confirm, 0 wrong, 7 of 7 planted mistakes caught. Still needed before going live: photos of one branch, same day.
**Building started 22/12:** steps 2a + 2b done: Drive folder per branch, "Quét ngay", timer 00:30 / 7:00 (`apps/api/src/photos/`,
`apps/web/src/sources/PhotosCard.tsx`). Off until `GOOGLE_DRIVE_KEY_FILE` is in `apps/api/.env`. R2 left for later. Steps 3a (tables, migration
`20261223100000_ledger`) and 3b (Confirm / Draft rules, `apps/api/src/photos/check.ts`) and 3c (reading with OpenAI + saving)
are done. Reading is off until `OPENAI_API_KEY` is in `apps/api/.env`; then every photo found is sent to OpenAI, up to $10 a month. First real reading
23/12: 8 of 8 photos, one phone digit wrong, $0.14, all Draft because the sample page is dated 10/10. Step 4, the page **Duyệt sổ thu**
(menu Dữ liệu, hidden until a photo was read), is done in code 23/12; no approval saved for real yet. Next: step 5, the page Khách hàng.
Tried for real 23/12: 8 of 8 photos saved. **Before the demo:** take `GOOGLE_DRIVE_KEY_FILE` and `OPENAI_API_KEY` out of `apps/api/.env`, restart the API, `pnpm demo:reset`,
so the card says "Chưa kết nối" as in the demo script.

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
- Kinh doanh counts "Số lượt thu" (lines of the sổ thu), not hóa đơn (changed 23/12).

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

**To build it for real (needs a plan in `plans/` first):** the API has no timer and no receiver table; the Cần chú ý
logic lives in the browser (`apps/web/src/dashboard/attendanceDay.ts`, `apps/web/src/pages/OverviewPage.tsx`) and must
move to the API; an always-on server and login are needed (the link in the message); sales lines stay sample numbers
until sổ thu is read. Keep the sender swappable (Zalo Bot / OA group / email).

## Before the demo (user)

1. `pnpm demo:reset` (type RESET). Do **not** upload the 21/12 file beforehand (it is uploaded live).
2. Chấm công → Chỉnh bố cục → Về mặc định → Lưu.
3. Chỉ tiêu KPI: every month with a dot → Mở lại để sửa (if approved) → Bỏ sửa đổi tháng này; tab Mức mặc định → Đưa tất cả về số gợi ý. December total back to **8,57 tỷ**.

## Việc tiếp theo

**START HERE (night of 23/12; the user goes on at the work computer in a new session):**
- **One Drive folder per branch, the app sorts the photos itself (user, 23/12):** plan `plans/2026-12-23-one-photo-folder.md`, **built 23/12, not committed**. Needs migration `20261225000000_one_photo_folder` (`pnpm --filter api db:migrate`, the user runs it);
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
- Both reset scripts now also empty `core.customer` and load a sample sổ thu (`packages/seed/src/sales.ts`): from the 1st to yesterday, CN01 and CN02 without yesterday.
  A reset also takes away the Drive folder links and the photos already read: paste the links again; reading costs again.
- A hóa đơn removed with "Bỏ" cannot be brought back on the screen.
- **Next work (user, 23/12): demo 2 = hóa đơn, kinh doanh, khách hàng, with the photo reading shown.** Plan `plans/2026-12-23-demo-customers-sales.md`, **all
  steps written 23/12, nothing committed yet**. Demo script section 8b, papers to copy by hand `docs/demo-papers.md`. **Not tried yet, needs the user:** a real save in Khách hàng, `pnpm demo:reset`
  with the new sample file (checked only with EXPLAIN on the real tables), the keys on the demo machine, one full run with the hand-written papers. Shown on the user's machine; photos only, no typing of hóa đơn. The client's whole list (meeting 22/12): chấm công, tính lương, kinh doanh + hóa đơn, khách hàng with repair history, báo cáo. No fixed date.
- **Photo reading cost: ON HOLD, waiting for the client (user, 23/12).** The user first asks whether the client accepts the cost; do not build or test before that.
  Direction if yes, nothing built or tested: sổ thu: **gpt-6.2-sol**, twice. Hóa đơn: **gpt-6-luna** first, checked by code against the
  sổ thu; only those that do not match are read again by gpt-6.2-sol, then the trưởng cửa hàng. Overnight batch. 17,000 photos a month: about $43–66 for reading if
  10–30% are read again (a guess), $53–81 with the app online; the strong model for everything would be ~$137. Details, fallback and rejected ideas (own machine, DeepSeek): the plan, "Cheaper reading".
  **Tell the client (user, 23/12):** AI reading about **$100 a month** for 22 branches at ~17,000 photos, more or less with the number and quality of the photos; running
  the app is separate ($10–15, not checked again). Confirmed after a trial, not a fixed price. $100 is the estimate ($43–66) plus room: it is reached at
  about 60% second reads, or about 25,000 photos at 30–40%. It only holds with the two-model way (today's code: about $270).
  **Ask the client:** is that cost OK; sổ thu pages and hóa đơn a day; is seeing the old photo enough; may photos go to an AI company abroad.
  - *Yes* → about 3 days of real photos of one branch (same-day sổ thu + all hóa đơn) → trial script → detailed plan → build.
  - *Too expensive, seeing the photo is enough* → link photos by the printed hóa đơn number: about $30–35 a month in total, not tested.
  - *No AI cost at all* → typing in the app (next point).
- **Other ways without AI reading (answer given 23/12)**, kept in case the client refuses the cost:
  1. *Typing in the app* (suggested if no AI): staff enter plate, phone, job and amount per payment and attach the hóa đơn photo as proof. No reading cost,
     right item names. Tables, customers and the review page stay; to build: an entry form and photo upload.
  2. *Excel upload*: no reading cost, but wrong columns are easy and photos are hard to attach.
  3. *Ordinary OCR*: usually weak on handwriting; **not tried** on our photos.
  4. *AI as built today* (strong model for everything): about $250 a month for 22 branches × 25 photos a day, about $130 with the overnight batch (not built).
  A mix is possible: some branches type, the others send photos.
  **Ask the client:** can the person taking the money type it on a phone **instead of** the paper book? Doing both would likely be skipped.
  Not yet in `docs/meeting-questions.md` (offered to the user, no answer yet).

00000. **User: `node scripts/rehearse.mjs --run`** before the demo: resets, imports the 21/12 file, checks the script's numbers, resets again.
0001. **Người dùng is built (22/12).** Migrated and logged in by the user. Committed and pushed.
   To confirm with the client: a trưởng cửa hàng may add new people at their own store; people who help at another store (their rows are
   set aside today); same code at two stores. **Thông báo is built (22/12)**: migrated; user makes the bot, puts the token in `apps/api/.env`, restarts the API, tries "Thêm người nhận" and "Gửi thử ngay"; about two days later again without writing to the bot. Next: go online (`docs/deploy.md`). The company has **no Zalo OA** yet
   (user, 22/12); the Zalo Bot trial needs only a personal Zalo account.
0000. **User (22/12): look at the simple flow** (Nhập chấm công, Cần xử lý), best with someone who has never seen the app. Maybe later:
   "Huỷ lần nhập này" (a wrong file cannot be taken back today).
000. **User (22/12): review Chi nhánh, nhân sự + Kết nối phần mềm.** Migration done, real saves
   all right (`scripts/try-saves.mjs`). Left: look at the pages, `pnpm demo:reset` (the try changed the numbers), commit. Later ideas: import the staff list from Excel, change history.

00. **User (22/12): review the Excel upload.** `pnpm install`, restart the API, try an .xlsx in Tải file lên, then
   `pnpm demo:reset` before the demo. Design doc updated 22/12: no Claude API for summaries, no n8n (cron in the backend
   sends messages from a fixed template), section "Định dạng file khi gửi tay". Not built: the cron.

0a. **User (22/12): review the Chấm công lists** (click each card, sort the branch table). Ideas left for after the demo:
   split "Cần chú ý" into today / repeated, remove repeated date and status blocks, group Lỗi dữ liệu by cause, Excel
   export, leave with / without permission (needs the client's answer, question 17).
0. **User (21/12 evening): review Lịch nghỉ chi nhánh.** `pnpm db:up` → `pnpm --filter api db:migrate` → `pnpm -r test`
   (the closure SQL tests only run with the DB) → try the page. Decide whether it goes in the demo.
   Meeting prep: `docs/meeting-questions.md` (39 questions, by area); client requirements doc read 21/12
   (https://claude.ai/artifact/APcehFod2RgnTGeTdHPsST — Claude skills + Google Drive plan; we steer to the web, see questions 1, 27–30).

0b. **User: Zalo report trial.** Finish the verification step in Zalo, create the bot, then follow "Trial steps" in
   "Zalo report trial" above. Tell Claude the result (line breaks OK? second send after two days OK?) → then a plan.
   Ask at the demo: does the company already have a verified Zalo OA (`docs/meeting-questions.md` question 26)?

0c. **User: get real photos** of one branch, sổ thu + all hóa đơn of the same day, into the Drive test folder → then the matching trial.
   Building goes on meanwhile (`plans/2026-12-22-ledger-photos-to-customers.md`, step 5 next). Also decide: rename "Số hoá đơn" → "Số lượt thu"?

1. **Decided 2026-12-20: keep running locally** (other machines use "Steps to start"). The hosted option stays
   ready but unused: `docs/deploy.md` (Vercel web + Railway API/Postgres, `pnpm cloud:reset`); no login yet, so a
   hosted API would be open to anyone with its URL.
2. User: review the new look in the browser (only Chấm công light/dark and Chỉ tiêu KPI dark were screenshotted):
   Upload page, date pickers, checkboxes in dark mode. Open: in 1440×1000 headless screenshots the sidebar background
   ends at ~910 px — not checked whether a real browser shows it.
3. After the demo, from the client's answers: shifts / rotating days off per person, opening hours, KPI per branch or per seller (→ maybe rename
   "Chỉ tiêu doanh thu"), meaning of "Vấn đề".
4. Next modules (Báo cáo chi nhánh, Vấn đề…) only when the user asks.
