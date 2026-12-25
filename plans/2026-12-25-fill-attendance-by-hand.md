# Điền chấm công: type one day of one branch by hand

Status: **on hold (25/12), not approved.** The user meant the file upload, not typing: see `2026-12-25-grid-people-and-month-report.md`.
Builds on `2026-12-25-month-grid-upload.md` (same table `core.day_mark`) and takes the place of its Part C.

## Why

- Today attendance only comes in as a file or from a machine (`POST /ingest/attendance`). A branch without either stays "chưa nhận".
- A day off is only known once the month grid is in. Until then the morning Zalo message says "vắng" for people on a day off.

## The screen

No new menu item. On **Nhập chấm công**:

- The yellow line that already names what is missing ("Ngày 24/12 còn thiếu 3 chi nhánh: CN04, CN09, CN11") gets each branch as a link. Under the file box: **Không có file? Điền tay**.
- Pick the day (today at first, never a day ahead) and the branch. Then the people of that branch on that day, one line each:

| Choice | Also asks | Counts as |
|---|---|---|
| **Đi làm** | | came, 1 công |
| **Trễ** | giờ vào | came; late or not follows the rule of the branch (Quy tắc chấm công) |
| **Nửa ngày** | | came, 0,5 công, never late |
| **Nghỉ** | | day off: not Vắng, not in the number expected |
| **Vắng** | | absent |
| **Chi nhánh khác** | which one | came, 1 công there |

- One button **Lưu** → "✓ Đã lưu CN04 ngày 24/12: 6 đi làm, 1 nghỉ" and **Điền tiếp CN09 ›**, until nothing is missing.
- Opening a saved day shows it as saved; change and save again. This is how one day of an Excel grid is corrected too.

## What is filled in at the start

| The branch on that day | Start |
|---|---|
| no data | everybody **Đi làm**, so only the exceptions are touched |
| has punches | what the app counts now: who punched shows the hour, who did not is **Vắng** |
| has marks (Excel or by hand) | those marks |
| on Lịch nghỉ chi nhánh | no form, only the reason: a closed day is not counted anyway |

Nothing is saved before **Lưu**.

## Rules

- **Punches keep the hour.** A person with punches and no change gets no mark. Punches with "Vắng" typed: the punches win. Punches with "Nghỉ": as today, counts as came and is in "Cần chú ý".
- **Typed "Đi làm" beats a missing punch.** So if a file comes later and a person is not in it, the person still counts as came. That is what "forgot to punch" needs.
- **An Excel grid sent later does not silently replace typed days.** When they differ, the question that exists already ("Tháng này đã có bảng công…") says how many typed days differ, with two answers: **Giữ số đã điền tay** (first choice) or **Lấy theo file**. `file_id` empty = typed by hand, so no new column is needed.
- People shown = at that branch on that day (moves counted), between first and last working day.
- Two people save the same branch and day: the last one stays. Both are in Nhật ký hệ thống with the name.

## Changes

1. **Migration:** `absent` in `core.DayMarkKind`. `20270101000000_day_mark` had not been run or committed on 25/12: if that is still so, it goes in there (one migration in all), else a second small one. The user runs it.
2. **`daily.sql.ts`:** `absent` without punches → absent; with punches → as if there were no mark. Tests: one per line of the tables above.
3. **API** (new `ingest/day.service.ts`, Owner and Kế toán): `GET /uploads/day?date=&branchId=` gives the people and the start; `PUT /uploads/day` saves in one transaction under the lock the grid uses, then rebuilds that day.
   Refused: a day ahead, a person not of that branch, Trễ without an hour, a closed day. Sentence in `log/actions.ts`: "điền chấm công CN04 ngày 24/12/2026: 6 đi làm, 1 nghỉ".
4. **`month.service.ts`:** the typed-days question above. Tests.
5. **Web:** `upload/DayForm.tsx` + `upload/day.ts` (logic, tests); links in the yellow line; `#/upload?fill=2026-12-24&branch=4`. Phone: one person per line, one box to choose, 44 px.
6. **Texts:** "bảng công ghi nghỉ" also fits a typed day; one person's history shows a typed Vắng as Vắng.
7. HANDOFF, `he-thong.html`, `demo-script.md` (a new button is on screen).

Order 1 → 7, in small steps, tests with each.

## Checks

- `pnpm -r test`, `pnpm -r lint`, web build; Chrome with faked answers, dark and light, computer and phone. Nothing saved by me.
- With no typed days every number stays as it is.

## Not in this plan

- **A login per branch** that sees and fills in only its own people. Bigger: a third role and limits on every page. The form takes one branch at a time, so it can be used then as it is.
- Days off known before (next week). A mark on a day ahead would make that day "the newest day" on Chấm công; needs its own look.
- Typing hours in and out for everybody. Công does not need it; Trễ asks the one hour that matters.

## Risks

- 22 branches by one person every morning is only light if most branches still send a file. If none do, the login per branch is needed soon.
- For the Zalo message, days off must be in **before** the sending time (Thông báo Zalo).
- "Everybody Đi làm" at the start is quick but can be saved without looking. The message after saving repeats the numbers, and the log keeps who saved.

## Open points (client, none blocks the work)

1. How many branches have no machine at all?
2. Who tells the Kế toán each morning who is off?
