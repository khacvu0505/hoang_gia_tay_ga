# Sổ thu: lines that match count by themselves

Status: **built 24/12 (approved by the user the same day, "làm như đề xuất"), merged into master 24/12, the merge is not committed yet.** No migration. **Tried for real 24/12 (22:33): right.** 4 photos of CN01, 21/12: the day was read from the page, lines 1 and 3 counted by themselves (1.410.000 đ), line 2 waits (950.000 against 750.000), day and plate filled in on the hóa đơn. $0.04 in all.

**As built:** question 1 = such lines keep waiting (reason `no_total`). Question 2 (can the branches write the day?) is still open, ask the client.
Added while building: the same page **and** its hóa đơn photographed twice never counts twice; those lines wait (`two_bills` / `page_date`). The day found through the hóa đơn is saved on the page.
Only the page's own lines are named in the message after a day is picked, but the rule runs over the branch's last 14 days, like the nightly job.

**Why (user, 24/12):** with 22 branches nobody has the time to open and approve every page. What is fine and has no difference should count by itself.
> Dòng nào khớp thì tự tính doanh thu. Kế toán chỉ xem dòng lệch hoặc thiếu.

This changes an earlier decision (22/12): "review by the Kế toán is mandatory" now holds only for lines that do not match.

## What blocks it today

The app already approves a line by itself (`check.ts`: no reason left = Confirm), but real pages never get there:

| Blocks | Real page of 21/12 |
| --- | --- |
| No total on the page (`page_total`) | the branch does not write one |
| No phone (`no_phone`) | the page has no phone |
| No day on the page (`page_date`) | "Ngày / /" at the top is left empty |
| Day of the hóa đơn misread | 3 of 3 wrong or missing |

## New rule: a line counts by itself when all of this is true

1. **The money is proved by a second source**, one of:
   - its hóa đơn has the same plate **and** the same amount, or
   - no hóa đơn, but the page has a total that adds up and two readings agree (as today).
   > Tiền phải có bằng chứng thứ hai: hóa đơn khớp biển số và số tiền, hoặc sổ có tổng và cộng khớp.

2. **The day is known**, one of:
   - written on the sổ thu, or
   - at least 2 matching hóa đơn of the page show the same day and none shows another, or
   - a person picked it.
   > Ngày có trên sổ, hoặc ít nhất 2 hóa đơn khớp cùng một ngày, hoặc có người chọn.

3. **No other warning**: unclear writing, another plate / amount / day on the hóa đơn, page sent twice, phone almost the same as the old one ...
   > Không còn cảnh báo nào khác.

No longer a reason to wait: **no phone** (no customer is made) and **no total on the page** (when rule 1 holds through the hóa đơn).

**Always waits for a person:** no hóa đơn and no total; any difference; a hóa đơn corrected by hand (as today).

## Details

- **Picking the day finishes the page:** when a person picks "Ngày của trang", the rule runs again at once and the matching lines count. One pick a page instead of approving.
  > Chọn ngày xong là các dòng khớp tự được tính, không cần bấm duyệt nữa.
- **Phone only on the hóa đơn:** the line takes it, so the customer is made. Today this shows "Khác số điện thoại".
  > Sổ không có SĐT mà hóa đơn có thì lấy từ hóa đơn.
- **Day of a matching hóa đơn cannot be read:** it takes the day of the page, because plate and amount already say it is the same visit. A day that reads well but is different still waits. (Changes B3 of `2026-12-24-edit-bill-date-plate.md`.)
  > Hóa đơn đã khớp mà không đọc được ngày thì lấy ngày của trang sổ.
- **Still visible:** such a line shows "✓ Đã tính" and can be opened again, as today.

## The page of 21/12 under this rule

| Line | Result |
| --- | --- |
| 1 and 3 | count as soon as the day is picked (same plate and amount as 045 and 050) |
| 2 | waits: sổ thu 950.000, hóa đơn 049 750.000, not matched |

The real page itself does not change: its hóa đơn were corrected by hand, so a person approves it.

## Steps

1. Rules and their tests: `check.ts`, `check.spec.ts`.
2. Saving: approve without a phone, phone and day from the matching paper: `ledger.service.ts`, `reading.spec.ts`.
3. Run again after the day is picked: `review.service.ts`, controller, tests; the message on `LedgerPage.tsx` says how many lines were counted.
4. Chrome check with fake data, all checks, `HANDOFF.md`, `demo-script.md`, `he-thong.html`.

## Risks

- A wrong amount could count without anyone seeing it only if the sổ thu **and** the hóa đơn are read as the same wrong number for the same plate. Not impossible, much rarer than one misreading.
- Tried on one real page only. How many lines will still wait at 22 branches is **not known**. Measure it with a week of real photos.

## Questions

1. Lines with **no hóa đơn on a page with no total**: keep them waiting (suggested), or let them count when two readings agree? Two readings by the same AI can make the same mistake.
2. Can the branches **write the day** at the top of the page? Without it somebody has to pick a day for most pages, because the hóa đơn days are often misread.
