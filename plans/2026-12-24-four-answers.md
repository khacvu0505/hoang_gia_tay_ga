# Four answers from the UX review: move ahead, take back a rule, name the other page, reopen a hóa đơn (24/12/2026)

**Status:** approved by the user on 24/12 (answer A to all four questions of `2026-12-24-ux-review.md`). **Built 24/12, tests after each, committed (`120e575`).** Checked by reading 24/12 (`2026-12-24-correctness-check.md`); real saves tried by the user 24/12 on a copy of the DB (`scripts/try-saves-2.mjs`): right. Results at the end.

No migration. How revenue and attendance are counted does not change.

## 1. Move a person from a day ahead

- **Saved as today:** `core.staff_move` ("before `date` the person worked at `from_branch`") and the new branch on `core.staff`. The daily summary already reads it that way.
- **New: "the branch on a day"** (`apps/api/src/catalog/branch-on.ts`). Everything that took `staff.branch` for "now" asks for today instead: list of people, number of people per branch (two places),
  Tìm kiếm, the page of one person, the log. A punch without a branch code gets the person's branch **on the day of the punch** (a file of 24/12 comes in on 25/12, when the move has begun).
- **On screen:** "Từ 25/12/2026 chuyển sang CN05" in the list, in the edit window and on the page of the person.
- **Cancel:** "Huỷ lịch chuyển" in the edit window, `DELETE /catalog/staff/:id/move`. Only while the day has not come. While a move is planned the branch cannot be changed in another way: cancel first.
- Not after the last working day.

## 2. Delete a rule that has not started

- `DELETE /rules/:id`, only when its first day is after today. The version before it gets its end date back, so nothing is left without a rule.
- "Xoá" on the rows "Sắp tới" of Quy tắc, with a question first.
- **Left for later (user):** taking back an attendance file. Written in HANDOFF.

## 3. Name the page that was sent before

- The page view compares again with the same test as the check (`isRepeat` in `check.ts`) and sends the best match: id, day, time sent. Nothing new is stored.
- Shown with the day and a button that opens it. When no page is found any more (its lines were removed), the old text and the list of the branch stay.

## 4. Reopen a removed hóa đơn

- `POST /ledger/bills/:id/reopen`: back to waiting, without a line, logged.
- **Never approved by itself:** the nightly job leaves it alone, and it does not count as the second paper that approves a sổ thu line. A person joins it to a line.
- "Hóa đơn đã bỏ" at the end of Duyệt sổ thu, closed at first, newest 100.

## Then

Fresh helpers try the four, and the last edits of the review that nobody tried again (the count after an upload, the words when typing a sổ thu by hand).

## Results (24/12)

Same way as the review: the real web app, a made-up API in memory, helpers (AI, not real people) who saw only pictures. Reports: `.dev-tools/app/ux/bao-cao/` (kt6, kt7, chu4, chu5).

| Task | Result |
|---|---|
| Move from Monday, then cancel (kế toán, computer) | Done alone (kt6) |
| The page sent twice: find the other one, compare, leave out | Done alone (kt6) |
| Remove a hóa đơn, open it again | Done alone (kt6), but had to guess that its money is not counted yet: now it says so, and how to join it |
| Upload a file: do the counts agree? | Done alone (kt7): 291 + 7, 294 + 4, 296 + 2, always 298. The last message did not name the 2 rows left out: now it does (replayed: "trong đó 2 dòng bỏ qua, không lưu") |
| Type a sổ thu by hand | Done alone (kt7): always clear what was saved and counted |
| Wrong rule date, delete, right date; move and cancel (owner, phone) | CHU5 |

**Fixed after they tried:** on a phone "Sửa", "Mở lại", "Bỏ", "Tắt" stood outside the screen, so the owner could not find how to move a person (chu4); they now stay in view. Notices with buttons put the buttons under the words on a phone.

**Seen, left alone:** two CN06 pages of the same day in the list, and only the open page says which one repeats; "Mở ảnh" on Duyệt sổ thu opens the upload box, not the photo itself; a saved line shows "Mở lại để sửa" only after a click on it.

**For the client, not changed (it is how attendance is counted):** a person with only a check-out counts as present and "Đúng giờ". Already question 12 in `docs/demo-script.md`; the helper found it confusing too.
