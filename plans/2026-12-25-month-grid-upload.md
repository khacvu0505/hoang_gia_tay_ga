# Bảng công tháng: take in the client's monthly attendance grid

Status: **approved 25/12 with the recommendations ("cứ làm theo đề xuất"). Parts A and B built 25/12, not committed; the migration has not been run.**
Part C (change one day by hand) moved to `2026-12-25-fill-attendance-by-hand.md`.

## Why

The client sent a workbook on 25/12 ("BẢN THÔNG TIN HOÀNG GIA CUNG CẤP.xlsx"; not in git, it holds pay data). Sheet
"2. Chấm công T10" is October 2026 for branches 394 and 398. It is not a list of punches but a **month grid**: one row per person, one mark per day.

## What the sheet holds (counted 25/12: 12 people × 31 days = 372 cells)

| Mark | Cells | Meaning (their own legend) |
|---|---|---|
| `1` | 208 | full day |
| `0,5` | 5 | half day |
| a time (`07:35`) | 1 | came late, still a full day |
| `OFF` | 15 | day off |
| `702`, `126`, `PVĐ` | 4 + 18 + 28 | worked at that branch |
| `NV` | 41 | has left the company |
| empty | 52 | not started yet |

- Layout: title with the month in row 1, weekday row 4 (with "Mã NV", "Chi nhánh"), day number row 5, people from row 6, their own totals in the last columns.
- 4 of 12 rows have no code ("Chưa có mã").
- **Staff codes are not stable:** by the client's own notes, one person is NV089 in October and NV092 in November.
- Their "Số lần trễ" column counts half days as late: it adds up to 6, the marks show 1. We never read their totals as data.
- It seems to feed payroll: for the one person that could be compared, 3 OFF × 1,5 = 4,5 days taken off, 25,5 paid, as on the payslip. One person is not proof.

## Today (checked)

- Our reader opens only the first sheet (`xlsx.ts`, `parseXlsx`): on this workbook that is the cover page. With only the right sheet in a file: 0 good rows, every row fails.
- `daily.sql.ts`: a person with no punch is `absent`. There is no day off and no half day, so 15 OFF cells would be 15 "Vắng".
- Days with no punch in the whole company get no rows, so a grid for October alone would show nothing.
- Rule 07:30 agrees with the one late mark (07:35). One case only; the real hour is still a question for the client.
- `702`, `126`, `PVĐ`, `394 NCT`, `398 LQĐ` look like CN05, CN04, CN15, CN01, CN21 (our reading of the addresses). The Kế toán confirms each once; it is then kept as another code (`core.code_alias`), as today.

## Idea

**Punches say when someone came. The grid says what the day counts for.** Both are kept; the punch upload does not change.

Same page, same file box (Nhập chấm công). The app sees by itself that the file is a month grid. No new menu item, no mode to choose.

1. Choose the file.
2. "Bảng công tháng 10/2026, 12 người, CN01 và CN21": the grid as read, and under it only what needs an answer:
   - a branch mark or name not known yet → which branch (asked once, remembered);
   - a row with no code, or an unknown code → choose the person, add a new one, or leave the row out;
   - `NV` or empty days at the start → "Ghi ngày làm cuối / ngày vào làm?", ticked by person. Never changed without a yes.
   - a mark not understood → the cell is named and left out.
3. **Lưu bảng công** → "Đã lưu 12 người, 211,5 công, 15 ngày nghỉ".

## Rules

| Case | Result |
|---|---|
| `1`, branch mark, a time | came to work, 1 công |
| `0,5` | came to work, 0,5 công; never late or early, the grid does not say which half |
| `OFF` | **Nghỉ**: not Vắng, not in the number of people expected |
| grid and punches on the same day | công from the grid; late / early from the punches |
| time in the grid, no punch | the time is used as the hour of arrival |
| `OFF` but there are punches | counted as came, and listed as "Bảng công ghi nghỉ nhưng có chấm công" for the Kế toán |
| `1` but no punch | came (forgot to punch), no hour shown |
| branch in the grid, person not in it, no punch | not known: no row, not Vắng |
| branch not in the grid, no punch | "chưa nhận", as today |

- A branch counts as received only when the grid has **its own rows**. One person of 394 marked `126` must not turn everybody at CN04 into Vắng.
- The month comes from the title and is checked against the weekday row (1/10/2026 = T5). They disagree or there is no title → the page asks for the month.
- The same month sent again replaces the marks of the people in the file; the page says first how many days change.

## Changes

**Part A: understand OFF and half days (needed whatever file comes)**
1. Migration `20270101000000_day_mark`, only adds: `core.day_mark` (staff, date = key; `full` / `half` / `off`; branch worked at; branch of the grid; hour of arrival; file), `off` in `mart.DayStatus`, `off` and `off_punched` in `mart.daily_branch`. The user runs it. `month_grid` in `raw.UploadKind` is in the same file, because it had not been run when Part B was built.
2. `daily.sql.ts`: a seventh source `mark` and the rules above. A day exists when it has a punch **or** a mark; `dataRange()` too. `present` is now "not absent and not off".
3. Tests in `daily.sql.spec.ts`: one per line of the rule table.
4. Screens and texts that count people: Chấm công, Tổng quan, the history of one person, the Zalo message, Trợ lý AI. "Nghỉ" is shown as a quiet number, never as a warning.

**Part B: read the grid**

5. `month-grid.ts` (new, no DB): finds the sheet and the header, reads the marks, checks the month. Every sheet is looked at, not only the first.
   Several month grids in one file → the page asks which one.
6. `POST /uploads/preview` answers `kind: 'punches' | 'month'`. New `POST /uploads/month`: saves in one transaction, then rebuilds that month. Sentence in `log/actions.ts`. Owner and Kế toán.
7. Web: the review screen and the questions, reusing the windows for unknown codes and new people.
8. `docs/HANDOFF.md`, `docs/he-thong.html`, `docs/demo-script.md`.

**Part C, later:** change one day by hand on the screen (OFF ↔ 1 ↔ 0,5). Until then: correct the Excel file and send it again.

Order: A1 → A2 → A3 → A4, stop for a look, then B5 → B8. One small step at a time.

## Tests

- Fixtures are **made up**, in the same layout. The client's file never goes into git.
- By hand, saving nothing: the real sheet must read as 12 people, 211,5 công, 15 OFF, 50 days at another branch, 1 late.
- With no marks in the DB every number stays as it is today (existing tests unchanged).
- `pnpm -r test`, `pnpm -r lint`, web build, Chrome with faked answers.

## Not in this plan

- Tính lương. The grid is its first input, but the formula is not known.
- Codes that change every month. Our app expects one code per person for good (`core.staff.code`). If they really change, that needs its own plan.

## Risks

- **Never save the real grid into the sample DB:** sample people use the same codes (all 8 codes of the sheet exist there, as other people at other branches).
- If the grid is only filled in at the end of the month, the morning message still calls people on a day off "vắng" during the month. Only a daily grid, or a list of days off known before, fixes that.

## Open points

1. ~~**The file of line 2.4**~~ Not a blocker (user, 25/12: start Part B). ("Chấm công tháng 10/2026 … đã có file đính kèm") is not in the workbook. If it is the export of the machine, look at it before Part B. (user → client)
2. Who fills in the grid, and every day or at the end of the month? (client)
3. Is there one staff code that never changes? (client)
4. Is this grid the same for all 22 branches: one file for all, or one per branch? (client)
5. ~~Part A now, Part B after the 2.4 file?~~ Yes (user, 25/12).
6. ~~`OFF` with punches: count as came and list it?~~ Yes (user, 25/12): it is in "Cần chú ý".

## Part A, done (25/12)

- Nothing changes on screen until there are marks, and nothing can write marks before Part B. "nghỉ" shows only when it is more than 0.
- One person's days: "Nghỉ", "Nửa ngày", "Có đi làm" (the grid says they came, no hour), "bảng công ghi nghỉ" under a day off with punches.
- A person or branch with marks cannot be deleted, as with punches.
- **Checked:** 14 hand-checked cases for the SQL; with no marks the new SQL gives the same totals as the stored summary of the local DB; the
  dashboard, catalog and rules tests against the real tables with the new ones replaced by subqueries, with and without marks (read only);
  the INSERT planned with EXPLAIN; web tests, lint, build; Chrome with faked answers, dark and light, computer and phone (`.dev-tools/app/day-off.mjs`).
- **Not checked:** the migration itself and a real rebuild with marks. Before the migration 6 API tests on the local DB fail (missing columns), and so do Chấm công, Tổng quan and uploads.

## Part B, done (25/12)

- `ingest/month-grid.ts` reads, `month.answers.ts` checks what the page sends, `month.service.ts` previews and saves; `upload/month.ts` and `upload/MonthReview.tsx` ask.
- **A code is not trusted when the staff list has it at another branch:** the page shows the name and waits for a yes. On the client's file and the sample list this catches all 8 codes.
- Branch names are remembered (`core.code_alias`), staff codes are not, because the client gives them out again.
- **Saving replaces the whole month** of the branches and people in the file, after a yes that says how many days change and who is no longer in it.
  This is why the same file sent twice is not refused, unlike punches.
- Nothing is guessed on save: an unknown person, branch or mark, or two rows for one person on one day, is refused. Days after today are not saved.
- First and last working days are only written for the ticked rows.
- Left out, against the plan: "Thêm chi nhánh" on this page (rare; Chi nhánh, nhân sự has it).
- **Checked:** tests with a made-up file; the client's file with the real local lists, read only, nothing saved: 12 people, 211,5 công, 15 OFF, 5 half days, 50 elsewhere, 1 late;
  Chrome with faked answers, dark and light, computer and phone (`.dev-tools/app/month-grid.mjs`).
- **Not checked:** the migration and a real save. Before the migration 7 API tests on the local DB fail (missing table and columns).
