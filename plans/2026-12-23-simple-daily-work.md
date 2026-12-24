# "Làm mỗi ngày": two pages, one main button each

Status: **done (approved and built 23/12), not committed yet.** Tests, build and a Chrome check with faked answers pass.
Small difference: a page whose total was wrong can be approved with the one button again as soon as the corrected amounts add up to the paper.

## Why (user, 23/12)

"Các mục bên trong này có thể làm đơn giản được không" (menu: Nhập chấm công · Cần xử lý 165 · Duyệt sổ thu 23).

What the numbers are (local DB, read only, 23/12):
- 165 = rows, not jobs: 41 rows with an unknown staff code (34 codes), 41 with an unknown in/out word (3 words), 83 with a missing or unreadable time or staff code. About 38 answers.
- 23 = 16 sổ thu lines + 7 hóa đơn not in a sổ thu. Of the 16 lines: 2 only wait for the day, 11 for the day and a missing hóa đơn photo, 3 have something else.

## 1. Cần xử lý moves into Nhập chấm công

It only ever holds attendance rows, so it is the second half of the same job.
- Page, top to bottom: the file box → "Cần bạn trả lời" (words, codes) → files already sent.
- The 83 rows become one closed row: "83 dòng thiếu hoặc sai", **Bỏ qua tất cả** / Xem từng dòng.
- Tabs Đã bỏ qua / Đã sửa and the "Đã nhớ" words go behind one link "Xem dòng đã xử lý". The 3-step bar goes.
- Menu number = answers needed (a code, a word, or the closed row = 1 each), not rows. The API count changes with it; the page still says how many rows.
- `#/errors` and `#/errors?file=` keep working: they open the same page at the questions.

## 2. Duyệt sổ thu

- No tick boxes, no "Chọn N dòng chỉ vướng ngày". One button: **Duyệt N dòng đọc rõ**, with the day and the money in the confirm window.
- "Đọc rõ" = nothing wrong except the day of the page and / or a missing hóa đơn photo. Never when the page total is wrong or the page looks sent twice.
  The money comes from the sổ thu, so a missing photo does not make it wrong; the window says how many lines have no photo. A photo that comes later: Mở lại, then join.
- Lines that need a look come first; after one is approved the next one opens by itself.
- The three totals become one line: "✓ Cộng khớp với sổ", or the difference in red.
- The line editor, the photo, Sửa hóa đơn and the loose hóa đơn list stay.

## Not changed

Who may see what (roles, API checks), how files and photos are read, what counts as revenue. No migration.

## Steps

1. Duyệt sổ thu (web only) + tests.
2. One page for attendance, API count + tests, links, menu for both roles.
3. Chrome check with faked answers (computer, phone, manager), demo script, HANDOFF.
