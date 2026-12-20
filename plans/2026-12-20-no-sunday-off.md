# Chấm công — work every day; a day without data just says "không có dữ liệu"

Status: **done 2026-12-20**. Approved ("ok start thôi"); user ran `pnpm demo:reset`, counts match (4118 / 206 / 2128).

User (20/12): "làm các ngày trong tuần luôn chứ không có nghỉ, trừ những dịp lễ và tết thôi", then: no need to know
which days are holidays — a day with no data just shows "Hôm nay / 20/12/2026 không có dữ liệu". No holiday list.

## Where "Sunday off" lives today (checked)

- API: `apps/api/src/summary/daily.sql.ts:9` `DEFAULT_DAYS_OFF = [0]`; the summary skips those weekdays.
  `GET /dashboard/meta` returns it as `daysOff` (`dashboard.service.ts:43`).
- The summary is rebuilt for the whole date range of an uploaded file (`ingest.service.ts:152`), and makes a row for
  every staff member on every day in that range. So a closed day (Tết) **inside** a file would show everyone "Vắng".
- Web: header note `dashboard/workdays.ts` ("…là ngày nghỉ…", orange "Chưa có file chấm công ngày …"); empty states
  `OverviewPage.tsx:169` "(có thể là ngày nghỉ)", `DashboardPage.tsx:287` "…là ngày nghỉ — không tính chấm công".
- Seed: `packages/seed/src/cli.ts:23` `daysOff: [0]`; main file 07/12–19/12, live demo file = last day + 2 (21/12).

## Steps

1. **API**: no weekly day off (`DEFAULT_DAYS_OFF = []`). New rule: a day with **no punch at all in the whole company**
   gets no summary rows — it is "no data", not "152 vắng". This covers Tết/holidays without a list. Tests.
2. **Web**: one neutral wording, no "ngày nghỉ":
   - header: "Hôm nay 20/12 chưa có dữ liệu chấm công — đang xem 19/12, ngày mới nhất." (grey);
     past days without data: "20/12/2026 không có dữ liệu chấm công" (grey, not orange);
   - empty state (Chấm công, Tổng quan): "Ngày 20/12/2026 không có dữ liệu.";
   - date picker: no greyed weekdays. Remove the now-unused day-off helpers and their tests.
3. **Seed** (writes files only): no days off; main file **07/12–20/12** (14 days, Sundays included); live file
   **21/12** = last day + 1. Regenerate `packages/seed/out/`.
4. **Docs**: demo script (header line, new numbers from `expected.json`), HANDOFF (expected counts after reset,
   Q11 answered: open every day, closed on holidays/Tết).
5. **You run** `pnpm demo:reset` (type RESET) — it wipes and reloads the local DB. Claude never runs it.

Checks: `pnpm -r test`, `pnpm -r lint`, web build; after your reset, a read-only browser check (13/12 and 20/12
have data; no "ngày nghỉ" text anywhere).

## Trade-off / open point

- If one branch is open on a day the others are closed, the other branches' staff show "Vắng" that day. Good enough
  until there is a shift/schedule list.
- Rotating days off per person (if staff do that) would also show as "Vắng" — question for the client.

## Done so far

- API: `DEFAULT_DAYS_OFF` and `daysOff` removed (SQL, rules preview, meta); `days` CTE keeps only dates with a punch.
  SQL test: Sunday counts; a date with no punch has no rows.
- Web: `workdays.ts` = one grey note (`attendanceNote` returns text); picker/presets/trend/empty states without days off;
  "ngày làm việc" → "ngày có dữ liệu".
- Seed: 14 days, no days off, next file = last day + 1. New files: main 07/12–20/12 (4324 rows, 206 bad), 21/12 (312, 15).
  Expected after reset: punches 4118, open errors 206, summary rows 2128 (scripts, HANDOFF, deploy.md updated).
- Demo script: header lines, 20/12 cards (146/152, trễ 10, vắng 6, về sớm 10 — from expected.json), errors 221;
  rows depending on live screens marked ⟳.

## After the reset (20/12)

- DB read-only: punches 4118, open errors 206, summary rows 2128, Sundays 13/12 + 20/12 have 304 rows; meta 07/12–20/12.
  `SEED_CHECK=1` dashboard test passes.
- Browser (fresh page): newest day 20/12; picker allows 13/12, 19/12, 20/12; 21/12 disabled (no data); 0 writes.
  A tab opened before the reset keeps the old range until F5.
- Demo script numbers filled from GET endpoints + `/rules/preview` (read-only transaction; rules count still 1).
  Not measurable without the live 21/12 upload: the 07:20 preview total after upload (script says "đọc trên màn hình").
