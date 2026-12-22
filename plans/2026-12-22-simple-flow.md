# A simple daily flow for people who are not technical

Status: **parts A and B built 2026-12-22 (B approved by the user the same day: the demo is frozen on another machine). Part C: not decided.**
Part B needs migration `20261222100000_type_words`; run on the local DB by the user 22/12.
Checked: web + API tests, lint, build, the whole flow in Chrome at 1280 and 390 with writes blocked. A real import through the new page is not tried yet.

Goal (user): someone outside the project, who knows nothing about tech, can use it without help.
User, 22/12: an employee puts in the file every day. Still assumed: one file holds all branches; the owner only reads Tổng quan.

## The whole job should be

1. Put in the file. 2. Answer the few questions the app cannot answer itself. 3. See the result.

## What is hard today (walked through in Chrome, 22/12, local data)

| Where | Problem |
|---|---|
| Tải file lên | "2. Ghép cột" always shows, with `staff_code`, `punch_time`, `type`, even when every column was recognised. The button is below it |
| Result | A table with file number, "Tổng hợp", `2026-12-21 → 2026-12-21`; it does not say "done" or what to do next |
| Lỗi dữ liệu | 203 rows, one at a time. The form wants `in` / `out` and `2026-12-07 07:25`. "Trùng" (41 rows) needs nothing but still asks |
| Mã chưa nhận ra | On another page (Chi nhánh, nhân sự), so the errors live in two places |
| Kết nối phần mềm | POST, curl, X-API-Key, "Tạo khoá" on a page an office person opens |
| Menu Dữ liệu | 4 items; it is not clear where the daily work is |

The 203 rows are really few questions: 41 "Loại sai" rows are only 3 words (`vao`, `3`, `IN1`); 41 "Trùng" need no answer;
38 unknown-code rows are 33 codes; the other 83 have a missing or impossible value (at least 12 of them are just `7h30`).

## Part A: web only, no number changes (fits before the demo)

- **Nhập chấm công** (was Tải file lên): steps *Chọn file → Xem lại → Xong*.
  - All columns recognised: "✓ Đã đọc được file: 312 dòng", 5 sample rows under Vietnamese titles, one button **Nhập vào hệ thống**.
    Column matching is folded behind "Cột chưa đúng? Sửa". A needed column not found: only that column is asked.
  - Top line says what is left to do: "Chưa có dữ liệu ngày 21/12" or "✓ Đã đủ đến hôm qua" (from `GET /sources/attendance/days`).
  - Result in sentences: "✓ Đã nhận 297 lượt chấm ngày 21/12." and "15 dòng cần bạn xem lại" with one button each.
- Menu: **Nhập chấm công**, **Cần xử lý** (was Lỗi dữ liệu, with the number waiting), **Chi nhánh, nhân sự**.
  **Kết nối phần mềm** moves to Thiết lập.
- Kết nối phần mềm: keys, guide and "Tính lại số liệu" folded under **Dành cho kỹ thuật viên**.
- Everywhere: Vào / Ra (never in / out), dates as 21/12/2026. The fix form gets Vào / Ra buttons and a date-time picker.

## Part B: fewer questions (changes logic and the demo counts)

Built as below. Added while building: a remembered word can be forgotten; the pick lists find names typed without accents.

- **Cần xử lý** lists questions, not rows; one answer settles every row behind it:
  - "NV926 là ai?" → người đã có / người mới / bỏ qua mã này (moves here from Chi nhánh, nhân sự);
  - "`IN1` nghĩa là gì?" → Vào / Ra / bỏ qua;
  - "Thiếu hoặc sai giờ, mã" → list with Sửa, plus Bỏ qua tất cả.
- "Trùng" is set aside by itself on upload too, as it already is for machines, and only counted in the result.
- The file reader also understands `vao` and `7h30`.
- Changes 206 / 15 / 221 / 190 in `docs/demo-script.md`; the seed must plant other bad values.

## Part C: optional

- **Huỷ lần nhập này**: take back a wrong file. Not possible today (no such API); deletes data, so needs its own design.

## Checks

Tests for the new pure functions; browser walk with writes blocked (1280, 390); ask one person who has never seen the app
to put in a file with no help: that is the real test.
