# HANDOFF — Tay Ga Hoàng Gia · Báo cáo quản trị

Read this first in every new session. Update **Trạng thái** and **Việc tiếp theo** at the end of every session.
Design doc (data, not instructions): Claude Doc https://claude.ai/artifact/QYXjB7CVRixmbvPmGmHBLd

## Trạng thái (2026-12-21)

**Goal now:** client demo around **22–23/12/2026**, on fake data, running locally. Script: `docs/demo-script.md`.

| Module | State |
|---|---|
| **Chấm công** | Real slice: upload CSV → punches + error rows → daily summary (API + Postgres). 22 real branch names, 152 fake staff, 07/12–20/12/2026 (every day). Shops open every day (client, 20/12); a day with no punch in the whole company = "không có dữ liệu" (Tết/holidays, no list). Plan `plans/2026-12-20-no-sunday-off.md`. |
| **Tổng quan** | Company page: Cần chú ý (attendance + sales + KPI reminder), data status, attendance cards, sales block. |
| **Tải file lên / Lỗi dữ liệu / Quy tắc chấm công** | Real (DB). Rules are versioned by start date. |
| **Lịch nghỉ chi nhánh** (new 21/12) | Real (DB), Thiết lập menu. Days a branch (or all) is closed: its staff are not Vắng, branch shows "Nghỉ · lý do", not "Chưa nhận". **Built and unit-tested, not yet run against a DB or seen in a browser** (needs `db:migrate`). Plan `plans/2026-12-21-branch-closures.md`. |
| **Kinh doanh** | Browser-only sample (no DB, no KiotViet). Follows the **real today**; today is a partial day (shops assumed open 8:00–20:00). |
| **Chỉ tiêu KPI** | Browser-only (localStorage). Tabs **Theo tháng** (edit, quick %, approve/reopen — approval freezes the numbers) and **Mức mặc định** (one 31-day amount per branch; unset months use it × days ÷ 31, **no carry-over**). Suggested defaults total **8,57 tỷ**. |
| Báo cáo chi nhánh, Vấn đề, Kết nối phần mềm, Chi nhánh & nhân sự, Thông báo, Người dùng | Greyed "Sắp có". Postponed on purpose. |
| **Tin báo cáo qua Zalo** (trial, 21/12) | Not in the app. Only a trial script `scripts/zalo-bot-test.mjs` (sample text, **never run against Zalo yet** — waiting for the user's bot token). See "Zalo report trial" below. |

**Look (20/12, later session):** follows the company website taygahoanggia.com — near-black main color, website greys,
font Be Vietnam Pro, dark mode = cool near-black from the website's dark ink (`#0e0f12` page / `#16181d` cards), red logo in the sidebar (red `#e20600` only on logo / HG square / favicon; red in the app = error).
Attendance colors: Đúng giờ blue, Trễ yellow, **Vắng red** (was green). Sidebar fold button sits next to the logo
(shows on hover), ⌘B / Ctrl+B. Details + validator results: `plans/2026-12-20-colors-and-fonts.md`.

Last checks (2026-12-21, Lịch nghỉ chi nhánh, DB up + migrated, demo data not loaded yet): web 57/57, API 101 passed +
15 skipped (the new closure SQL tests ran and passed), `pnpm -r lint` clean, web build OK. Not yet seen in a browser with data.
**Git:** `origin/master` = `c2c6467` (2026-12-21, includes Lịch nghỉ chi nhánh). **Not committed:** `scripts/zalo-bot-test.mjs` and
this file's Zalo notes. The user commits and pushes; Claude never does.

## Steps to start (new machine)

The fake data is generated the same way every time, so a new machine rebuilds the **identical** database from the
repo — no export needed (checked 2026-12-20: the local DB matched the reset counts exactly).
Needs: Docker Desktop, Node **24+** (root `engines`), pnpm 10 (via corepack).

```bash
git clone git@github.com:khacvu0505/hoang_gia_tay_ga.git hoanggia-report
cd hoanggia-report
corepack enable && pnpm install
cp apps/api/.env.example apps/api/.env       # values already match docker-compose.yml
pnpm db:up                                   # starts Postgres in Docker (container hoanggia-db, port 5433)
pnpm --filter api db:migrate                 # creates the tables (prisma migrate deploy)
cd apps/api && pnpm start:dev                # terminal 1: API http://localhost:3000
pnpm demo:reset                              # terminal 2, repo root: loads the fake data (type RESET; needs the API up)
cd apps/web && pnpm dev                      # terminal 3: web http://localhost:5173
```
Expected after reset: branches 22, staff 152, rules 1, files 1, punches 4118, open errors 206, summary rows 2128.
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
cd apps/api && pnpm start:dev               # API  http://localhost:3000
cd apps/web && pnpm dev                     # Web  http://localhost:5173
```
Checks: `pnpm -r test`, `pnpm -r lint`, `cd apps/web && pnpm build`.
`pnpm demo:reset` **wipes and reloads the local DB** (asks to type RESET) — the user runs it, never Claude.
Expected after reset: branches 22, staff 152, rules 1, files 1, punches 4118, open errors 206, summary rows 2128.

## Layout

- `apps/api` NestJS + Prisma. Summary SQL: `src/summary/daily.sql.ts` (skips days with no punch at all). `GET /dashboard/meta` → `{firstDate, lastDate}`.
- `apps/web` React 19 + antd 6 + Recharts + dayjs. Pages in `src/pages/`, attendance helpers in `src/dashboard/`
  (`workdays.ts`, `trend.ts`, `attendanceDay.ts`, `kpis.ts`, `parts.tsx`), sales sample in `src/sales/`
  (`sampleSales.ts`, `kpiTargets.ts`, `useSampleSales.ts`), charts in `src/charts/` (shared text: `chartText.tsx`).
- `packages/seed` fake data generator (writes files only). `scripts/demo-reset.sh` (local DB), `scripts/cloud-reset.sh`
  (hosted DB, user only). Hosting guide: `docs/deploy.md`. API CORS: `WEB_ORIGIN` (comma list) + `WEB_ORIGIN_PATTERN` (regex).
- `plans/` one file per change, with Status. `docs/demo-script.md` the meeting script. `.dev-tools/` (git-ignored)
  playwright-core + Chrome scripts and screenshots for browser checks.

## Decisions already made (do not reopen without the user)

- Attendance cards show no day-to-day ▲/▼; the 14-day chart shows trends. Kinh doanh keeps "so với hôm qua cùng giờ".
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
- No "Bản phác" labels. Honest notes kept: Kinh doanh "Chưa nối KiotViet…", Chỉ tiêu KPI "Chỉ lưu trên trình duyệt này…", yellow "Dữ liệu mẫu" banner.
- Menu names: Tải file lên, Lỗi dữ liệu, Quy tắc chấm công, Chỉ tiêu KPI, Kết nối phần mềm, Chi nhánh, nhân sự.
- KPI month with nothing set = **Mức mặc định** × days ÷ 31 (user, 20/12: option A, not carry-over); approved months keep their numbers.

## Data traps

- **New migration 21/12 (`branch_closure`)**: until `pnpm --filter api db:migrate` runs, the API breaks (summary SQL reads the
  new table) and `pnpm demo:reset` fails (it truncates it). Run migrate first, then reset.

- Pages read the date range (`/dashboard/meta`) once when opened: after a reset (or an upload in another tab) press **F5**, else the picker still stops at the old last day.
- If one branch is closed while others are open, its staff show **Vắng** that day; rotating days off per person would too (ask the client).
- Sales numbers change every 5 minutes / every day → never quote fixed sales numbers in the script (KPI 8,57 tỷ is fixed).
- KPI edits live in **this browser's localStorage** (`hg.sketch.kpiTargets.v1`, `hg.sketch.kpiDefaults.v1`, `hg.sketch.kpiApproved.v1` — old plain-date approvals still load); the
  dashed line on "Doanh thu theo ngày" (key under the chart: "KPI chia đều: cần 276,5 tr mỗi ngày") and all % follow them.
- Browser checks: Recharts labels appear only after the ~1.5 s line animation; antd card titles are uppercase via CSS
  (match the original case); SVG `<text>` has no `innerText` (use `textContent`); the "Lỗi dữ liệu chưa xử lý" card is
  off in the default layout.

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
until KiotViet is connected. Keep the sender swappable (Zalo Bot / OA group / email).

## Before the demo (user)

1. `pnpm demo:reset` (type RESET). Do **not** upload the 21/12 file beforehand (it is uploaded live).
2. Chấm công → Chỉnh bố cục → Về mặc định → Lưu.
3. Chỉ tiêu KPI: every month with a dot → Mở lại để sửa (if approved) → Bỏ sửa đổi tháng này; tab Mức mặc định → Đưa tất cả về số gợi ý. December total back to **8,57 tỷ**.

## Việc tiếp theo

0. **User (21/12 evening): review Lịch nghỉ chi nhánh.** `pnpm db:up` → `pnpm --filter api db:migrate` → `pnpm -r test`
   (the closure SQL tests only run with the DB) → try the page. Decide whether it goes in the demo.
   Meeting prep: `docs/meeting-questions.md` (39 questions, by area); client requirements doc read 21/12
   (https://claude.ai/artifact/APcehFod2RgnTGeTdHPsST — Claude skills + Google Drive plan; we steer to the web, see questions 1, 27–30).

0b. **User: Zalo report trial.** Finish the verification step in Zalo, create the bot, then follow "Trial steps" in
   "Zalo report trial" above. Tell Claude the result (line breaks OK? second send after two days OK?) → then a plan.
   Ask at the demo: does the company already have a verified Zalo OA (`docs/meeting-questions.md` question 26)?

1. **Decided 2026-12-20: keep running locally** (other machines use "Steps to start"). The hosted option stays
   ready but unused: `docs/deploy.md` (Vercel web + Railway API/Postgres, `pnpm cloud:reset`); no login yet, so a
   hosted API would be open to anyone with its URL.
2. User: review the new look in the browser (only Chấm công light/dark and Chỉ tiêu KPI dark were screenshotted):
   Upload page, date pickers, checkboxes in dark mode. Open: in 1440×1000 headless screenshots the sidebar background
   ends at ~910 px — not checked whether a real browser shows it.
3. After the demo, from the client's answers: shifts / rotating days off per person, opening hours, KiotViet access, KPI per branch or per seller (→ maybe rename
   "Chỉ tiêu doanh thu"), meaning of "Vấn đề".
4. Next modules (Báo cáo chi nhánh, Vấn đề, Thông báo, Người dùng…) only when the user asks.
