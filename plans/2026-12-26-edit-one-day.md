# Sửa chấm công: change one day of one person

Status: **approved 26/12 ("cứ làm flow đơn giản nhất có thể"), built the same day, committed (`d5cb9fe`). A real save by the user in `hoanggia_test` 26/12: only that day changed. Bỏ sửa not tried by the user yet.**
Builds on `2026-12-26-sheet-against-machine.md` (a typed day = `core.day_mark` with `choice = fixed`). Takes over the single-day part of `2026-12-25-fill-attendance-by-hand.md` (on hold); typing a whole branch-day stays there.

## Why

User, 26/12: "muốn sửa chấm công của 1 nhân viên nào đó thì làm sao để sửa? nếu chưa thì build giúp tôi".
Today a day can only be corrected by sending the sheet again, and "Sửa" is there only on days that differ. Rows of a punch file can only be fixed while they are errors. Nothing edits a saved day.

## The screen

No new menu item. Chấm công (or Tìm kiếm) → press the name → the list of days that exists (`StaffHistoryDrawer`). Each day gets **Sửa**; the form opens under that day:

    09/11  Đi trễ 15 phút   Vào 07:45   Ra 17:40                    [Sửa]
      (•) Cả ngày  ( ) Nửa ngày  ( ) Nghỉ  ( ) Vắng
      Giờ vào [07:45]   Làm ở chi nhánh khác?
      [Lưu]  [Hủy]

Made simpler than first planned (user, 26/12): the branch is only a small link, "Sẽ tính" is left out (the list shows the new result right after Lưu), Lưu stays grey until something changed.

- Filled in with what the day counts for now. Giờ vào only for Cả ngày, and may stay empty.
- Vắng only when the machine has no punch of that day.
- A changed day says "đã sửa" and has **Bỏ sửa, lấy lại số gốc**: back to what the sheet and the machine say.
- On a phone the late and early minutes stand under the status, so that Sửa fits.
- After Lưu the list and the page behind it show the new numbers.
- Owner and Kế toán. Every change is in Nhật ký hệ thống with who, the day, before and after.

## Search box on Chấm công (user, 26/12, after seeing drawings; built the same day, committed (`d5cb9fe`))

- "Tìm nhân viên để xem, sửa công", under the filters, in both Ngày and Tháng: type a name or a code → press the person → their days, with Sửa. `apps/web/src/search/StaffSearch.tsx`, uses the search that was there (`GET /search`, now up to 50 people; the menu search still shows 10).
- Accents and capitals do not matter: Châu, chau, CHAU, Chau find the same people (tested).
- A name on the page opens the month of the day that is viewed; when that day is among the newest 14 days the list stays the newest 14 (`monthToOpen` in `search/day.ts`).

## Rules

| Typed | Counts as |
|---|---|
| Cả ngày / Nửa ngày / Nghỉ | that, at the branch chosen, also against punches |
| Giờ vào typed | beats the hour of the machine; late or not by the rule of the branch |
| Giờ vào empty | the hour of the machine, if there is one |
| Vắng | absent (`choice = machine` on a day without punches) |

- The punches and what the sheet said are kept. Nothing is deleted.
- A typed day is no longer "Thiếu giờ ra".
- The sheet sent again: same cell → the typed day stays; another cell → asked, as today ("Giữ số cũ").
- Refused: a day that has not come, a day outside the first / last working day, a day the branch is closed.
- One typed day does not make the branch "đã gửi": the others there stay "chưa có dữ liệu".

## Steps (tests with each)

1. `daily.sql.ts`: a typed hour beats the punch; no "Thiếu giờ ra" on a typed day; a typed-only row (`file_id` empty) does not count as the grid of the branch. The results of the three local DBs are compared before and after.
2. `month.service.ts`: a sheet without a person does not delete days that were only typed.
3. API: `PUT /staff/:id/days/:date`, `DELETE` for Bỏ sửa; lock, save, rebuild that day; log sentence; rights.
4. Web: the form in the drawer, computer and phone.
5. HANDOFF, `he-thong.html`. The user tries it in `hoanggia_test`.

**No migration.** The columns are there since 26/12.

## Not now

Giờ ra, a reason for the change (would need a column), several days at once, a whole branch-day, days on which the whole company has no data (they are not in the list).

## Risk

Step 1 touches the SQL behind every attendance number: done alone, compared first. A day kept with "Giữ số cũ" that has an hour in the sheet will then use that hour and not the machine's; there is none saved today.
