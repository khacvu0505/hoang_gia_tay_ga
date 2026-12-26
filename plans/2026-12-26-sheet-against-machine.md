# Sheet and machine say different things: show it, let a person choose, remember it

Status: **approved (26/12), built 26/12, committed (`d5cb9fe`).** Migration run by the user on the three local DBs. Step 7 done by the user in `hoanggia_test`: 3 questions as planned, one of each choice, every day compared, 0 differences; the same sheet again asks nothing. This is Flow A (a sheet is uploaded while punches are there). Flow B (punches come after the sheet) is a later step, see the end.
Builds on `2026-12-25-month-grid-upload.md` (table `core.day_mark`).

## Why

User, 26/12: when an automatic feed is running and somebody also uploads, "nếu có điểm khác thì sẽ có highlight lên và họ có thể chỉnh rồi update để lưu lại data đúng".

Today:
- A sheet against an older sheet: every changed day is shown in colour, but only "approve all" or "go back" (`MonthCompare.tsx`).
- A sheet against punches: `month.service.ts` never looks at `core.punch`. `daily.sql.ts` decides by fixed rules. Only "OFF with punches" is shown, after the save, in Cần chú ý.

## The screen

The screen that exists (`MonthCompare`) gets one more part on top, and choices per day. It opens when the month is already there **or** a day differs from the machine. Nothing is saved before the button.

    Khác với máy chấm công: 3 ngày                    [Chọn tất cả theo sheet]
    Nguyễn Văn Hùng · 09/11    Máy 07:20 – 17:40 · Sheet OFF
       (•) Theo sheet   ( ) Theo máy   ( ) Sửa → Cả ngày / Nửa ngày / Nghỉ, chi nhánh

    Khác với bảng công đã lưu: 2 ngày                 [Chọn tất cả theo sheet mới]
       (•) Theo sheet mới   ( ) Giữ số cũ   ( ) Sửa

    [Cập nhật và lưu]   [Quay lại, chưa lưu]

- "Theo sheet" is chosen at the start. No difference at all = saved at once, as today.
- People who are not in the new file any more: as today, a red warning for all of them, no choice per day.
- A day in both parts is shown once, under the machine, with the old number beside it.

## What is asked

| Sheet | Machine | Asked | "Theo sheet" | "Theo máy" |
|---|---|---|---|---|
| OFF | punches | yes | day off | came |
| 1 or 0,5 | no punch, but the branch has punches that day | yes | came, 1 or 0,5 công | Vắng |
| branch X | first punch at branch Y | yes | worked at X | worked at Y |
| another hour | punches | no | the hour of the machine | |
| 0,5 | punches, same branch | no | 0,5 | |
| empty | punches | no | counted from the punches, one line of text | |

Only days that are over: today's punches are not complete. A branch without punches that day is not compared (its machine sent nothing).

**One rule changes (25/12: "OFF with punches counts as came"):** it stays so until somebody chooses. After "Theo sheet" the day is a day off.

## How it is remembered

Migration `20270102000000_day_mark_choice`, only adds, on `core.day_mark`:
- `choice`: `sheet` / `machine` / `fixed`, empty = nobody chose (all rows of today).
- `file_kind`, `file_branch_id`, `file_late_at`: only with `fixed`: what the sheet said. Empty = its cell was empty, so an old day that is kept although the new sheet left it out is remembered too.

So `kind` and `branch_id` stay the value that counts, and a sheet is always compared with what the sheet said before:
- The same sheet again: no question, the choice stays.
- That day is changed in the sheet: shown and asked again, with "đã sửa trong app" beside it.

The Google Sheet itself is never changed (view only).

## Steps (small, tests with each)

1. **Migration + Prisma schema.** The user runs it, on each DB in use.
2. **`daily.sql.ts`:** `machine` = as if there was no mark; `sheet` / `fixed` = the mark decides day off and branch, punches still give the hour. Same for the branch in `dashboard/month.ts`. Tests: one per line of the table, and rows without a choice give the same result as now.
3. **`ingest/machine.diff.ts`** (new, no database): marks + punches → the days to ask. Tests.
4. **`month.answers.ts`, `month.service.ts`:** `choices` per person and day; the differences are worked out again inside the lock, and a day without an answer sends the list back, so punches that arrive in between are never skipped. Choices kept when the sheet did not change. Tests.
5. **Web:** `MonthCompare.tsx` with the choices, logic and tests in `month.ts`; computer and phone, 44 px.
6. **Texts and documents:** sentence in Nhật ký hệ thống ("…, 3 ngày chọn theo máy"), HANDOFF, `he-thong.html`, `demo-script.md`.
7. **Try it:** a made-up punch file for November that differs from the test sheet on known days, saved by the user in `hoanggia_test`; then every day compared with a separate count.

Agreed with the approval: "Theo máy" on a day without a punch = Vắng; "Theo sheet" on an OFF day with punches = a day off.

## Risks

- The day SQL feeds every attendance number (Tổng quan, Chấm công, Zalo, Trợ lý AI). Step 2 is done alone and must change nothing for rows without a choice.
- Until the migration has run, attendance pages fail with the new code: migrate first, then start. A push to `master` runs it on the client's link by itself.
- Many people who forget to punch = a long list. "Chọn tất cả theo sheet" is one press.
- New people of the sheet: punches that waited under their unknown code come in after the save, so they are not compared yet (Flow B).

## What was built differently

- The log and the done page say how many days went by the machine and how many were typed or kept.
- The 409 is now `month_differs` (was `month_exists`), with `exists`, `changes` and `questions`.
- A day that is also in the grid of another branch and says the same there is not compared with the punches.
- Punches that came after a save are asked when the same sheet is sent again: the first half of Flow B for free.

- User, 26/12: a line under each day, "→ Sẽ tính: …", says what the day will count for with the choice made.

## Not now: Flow B

(User, 26/12: the automatic flow starts only after the client's information about the machine is there.)

Punches that come after the sheet: the day keeps the rules of today and goes into a list "Cần xem lại" on Nhập chấm công, with the same three choices. Uses the same columns. To be built when the client's machine is really connected.
