# Bảng công tháng: save the people too, and a report of the month

Status: **approved and built 25/12, not committed. A real save is not tried: the migration `20270101000000_day_mark` has not been run.** Builds on `2026-12-25-month-grid-upload.md` (Parts A and B, built, not committed).

## What the user asked (25/12)

While there is no automatic feed, uploading the client's file must save the employees and their attendance to the right records, so that reports can use them.

**Note from the user with the approval (25/12):** someone of one branch can help at another branch for some days, for example own branch CN01 but a week of punches at CN10. So:

- **Helping never changes the own branch.** Only a tick by a person does, and it is only offered from 14 days in a row until the end of the row (our number, a guess).
- The month counts those days for the person and names the branch, "7 (CN10)", from punches and from the grid alike. A branch also sees who came to help.
- The grids of both branches may hold the same person. Same fact twice is fine; different facts about a day are asked about before anything is replaced. Sending the grid of one branch never wipes the days the person has in the grid of another.
- Own branch sent nothing, or is closed that day, and the person worked elsewhere: shown and counted. The others there stay unknown, not Vắng.

## Made easier after a walk through the upload (approved and built 25/12)

1. A file sent again no longer makes a second person: people with a temporary code at the branch, or with the same name, are offered first. When the file has the real code by then, it replaces the temporary one.
2. Leaving with answers that are not saved asks first (`apps/web/src/leave.ts`: menu, links, Back, reload, "Chọn file khác").
3. One total everywhere, as in the month report: the client's file is **261,5 công, 50 of them at other branches** (their own column says 211,5 and counts the 50 apart).
4. "Người mới" is a button. 5. "Còn n câu chưa trả lời" jumps to the first one.
6. Branch names are guessed from the address (702, 398 LQĐ, PVĐ), only when one branch fits, and shown as a guess.
7. After saving, "Nhập tiếp" opens the next grid of the same file.

## A month sent again: look, then approve (user, 25/12)

The user wants to see at a glance what a corrected file changes before saying yes. The small box ("7 ngày công sẽ thay đổi") is now a screen (`MonthCompare.tsx`, `month.diff.ts`; the 409 `month_exists` carries `changes`): people who lose their công first, in red, with the number in the button; edited days as "13/10: 1 → OFF"; new people; days added for everybody as one line. The grid below shows only those rows, with the changed days coloured. "Quay lại" keeps every answer and the old month.

## Checked 25/12

| Needed | Today |
|---|---|
| Attendance of each person and day is saved | **Yes** (Part B; a real save not tried, the migration has not been run) |
| Day pages, Zalo and Trợ lý AI use it | **Yes** (Part A) |
| New employees are saved from the file | **Only one by one**, with "Thêm người mới". On an empty system that is a window for every row |
| A change of branch is saved | **No.** The days at the other branch are, but the staff list keeps the old branch. Notes say "Từ 14/10 chuyển sang 126", "Từ 4/10 chuyển sang PVĐ" |
| A report of the month: công of each person | **No page has it.** Only the days of one person, and counts of one day |

- **There are no names in the client's workbook.** The grid has code, branch and notes; the payroll sheet says names are hidden. A person or a list from the client must give them.
- 4 of the 12 rows have no code ("Chưa có mã"): new people. Leaving them out would leave them out of every report.

## 1. People are saved together with the grid

In the review, the rows nobody knows become one short table instead of windows:

| In the file | Họ tên | Mã | Chi nhánh | Vào làm |
|---|---|---|---|---|
| dòng 11 · có công từ 29/10 | *typed* | *typed, may be empty* | CN01 (from the file) | 29/10/2026 (from the file) |

- Or pick someone from the list, or leave the row out, as now.
- **Lưu bảng công** saves new people, dates, branch changes and marks in one transaction: all or nothing.
- **No code yet:** the app gives a temporary one (`TAM001`). Only a temporary code can be changed later, once, in Chi nhánh, nhân sự. Every other code stays fixed, as today.
- First and last working day from the grid: filled in for new people. For people already in the list still only when ticked.

## 2. A change of branch

- When a row is at one other branch from some day until the end of the month, the review offers a tick: "Chuyển sang CN04 từ 14/10?". Not ticked by itself: helping out for two weeks looks the same.
- A yes writes the same move as Chi nhánh, nhân sự (`core.staff_move`), so the days before stay with the old branch.
- **To solve in SQL:** those days then belong to CN04, and a branch that sent nothing itself is "chưa nhận", which hides its people. Someone with a mark must be shown and counted there, without turning the others into Vắng. Test for it.

## 3. The report of the month

On **Chấm công**, next to the day view: **Tháng**. One line per person, for one branch or all:

| Nhân viên | Công | Ở chi nhánh khác | Nghỉ | Nửa ngày | Trễ | Vắng |
|---|---|---|---|---|---|---|

- Counted from what is saved, punches and grid together, by the rules of the day page. Công = full 1, half 0,5; days at another branch are included and also shown apart.
- A person's line opens their days (the drawer that exists). Days without data are named on top, never counted as Vắng.
- **Tải Excel**: the same table, for the Kế toán.
- Not lương: the formula is not known.
- The client's own total columns are compared by hand once: 211,5 công + 50 days elsewhere, 15 OFF. "Số lần trễ" will differ on purpose (their formula counts half days as late: 6 against 1).

## Changes

1. `month.answers.ts`, `month.service.ts`: `newPeople` (row, name, code or empty, branch, first day), `moves` (rows); temporary codes under the lock. Tests.
2. `catalog.service.ts`: change a temporary code. Test.
3. `daily.sql.ts`: the point in 2. Tests.
4. `GET /dashboard/month?month=&branchId=` + the Excel file; Owner and Kế toán. Tests: the sum of the days equals the month.
5. Web: the table in `MonthReview.tsx`, the ticks, the Tháng view.
6. HANDOFF, `he-thong.html`, `demo-script.md`.

No new migration. Order 1 → 6 in small steps. Checks as always; nothing saved by me.

## Needed from the client

1. **A staff list: code, full name, branch.** Without it every name is typed by hand (once).
2. A code for new people, or is a temporary one fine?

## Not in this plan

- Typing attendance by hand (`2026-12-25-fill-attendance-by-hand.md`, on hold). Tính lương. A login per branch.
