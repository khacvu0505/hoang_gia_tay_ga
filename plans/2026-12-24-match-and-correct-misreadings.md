# Match on more signs, and correct what the AI misread

Status: **built 24/12 (approved by the user the same day), merged into master 24/12, the merge is not committed yet.** No migration. **Tried for real 24/12 (22:33): right.** 4 photos of CN01, 21/12: the day was read from the page, lines 1 and 3 counted by themselves (1.410.000 đ), line 2 waits (950.000 against 750.000), day and plate filled in on the hóa đơn. $0.04 in all.

**Changed the same night (user):** a plate one digit off is taken from the sổ thu (a known customer still wins), and the line shows what the hóa đơn was read as until a person approves it. Both readings of a hóa đơn are used to find its line.

**Changed 25/12 (user):** same plate and money, no other phone or model, but another day: the hóa đơn takes the day of the sổ thu, unless most hóa đơn of the page say that other day or a person chose it.

**As built, more exact than below:**
- Tried on the real readings of 21/12 in memory (nothing saved, no AI call): after the day is picked, lines 1 and 3 count, "V 100" becomes "W100", both hóa đơn get the day 21/12; line 2 is joined to 049 and waits with the 750.000 against 950.000.
- When one of the two days is not known, the photos must be sent within 24 hours of each other. When both are known they must be equal.
- A known customer's plate wins only when it is known **with this phone**: a plate alone (4 or 5 digits) says little.
- Bike type: only one misread letter is corrected ("V 100" / "W100"). "SH" and "SH 150i", or two different names, are left as they are.
- Corrected only when the money is the same. With other money the papers are joined to show it; when a person then approves the line, what is empty on the hóa đơn is filled in.
- If the line counts already, a hóa đơn with other money stays among the loose ones, so somebody sees it.
- Written down in `core.review_log` with action `auto` and no user; it does not count as a person's decision. A person's correction (action `edit`) always wins; since the merge of 24/12 also when it is one digit off the sổ thu, or the box was emptied.

Asked for: No extra AI cost: only text that was read already is compared.

**Why (user, 24/12):** use bike type, plate and phone together to find the right sổ thu line, then correct the misread part by itself.
> Dùng thêm loại xe, biển số, SĐT để ghép, rồi tự sửa chỗ AI đọc sai.

## Today

A hóa đơn is joined only when two of plate / phone / amount are exactly equal. Bike type is not used. One misread digit is enough to lose the match.

Real page of 21/12 (one page, so only an example):

| | Sổ thu | Hóa đơn | Today |
| --- | --- | --- | --- |
| Line 2 / 049 | 10002, Honda150, cash 200, transfer 750 | no plate read, Honda 150, 750 | not joined, the difference is not shown |
| Line 1 / 045 | 10001, W100 | 10001, V 100 | joined, two names for one bike |

## New matching

Signs: **plate** (same, or 1 digit off), **phone** (same, or 1 digit off), **bike** (same letters and digits, spaces ignored), **money** (same total; or same as only the cash or only the transfer part).

Always: only when **one** hóa đơn fits **one** line. Two that could fit = a person chooses. A day that reads well but is different = waits, as today.
> Chỉ ghép khi đúng một cặp hợp nhau. Có hai khả năng thì hỏi người.

1. **Same total + one of:** plate same or 1 digit off, phone same or 1 digit off, or plate not readable and bike the same → joined, corrected, **counts by itself**.
   > Đúng tiền và thêm một dấu hiệu: ghép, sửa, tự tính.
2. **Other total, but** plate or phone the same, or bike the same and the money equals the cash or the transfer part → joined, **waits**, and says which amounts differ. Line 2 above.
   > Lệch tiền: vẫn ghép để người duyệt thấy lệch, nhưng phải chờ.

## Which value wins

| What | Rule |
| --- | --- |
| Empty on one paper | take it from the other |
| Plate 1 digit off | the one that belongs to a known customer; else the sổ thu, which is read twice and must say the same both times |
| Phone 1 digit off | the one that belongs to a known customer with this plate; else **waits** (a wrong phone makes a wrong customer) |
| Bike type | the known bike of that customer; else the sổ thu |
| Day of the hóa đơn | the page's day when it cannot be read (built today) |
| **Money** | **never corrected by the app** |

> Số tiền thì app không bao giờ tự sửa. SĐT chỉ tự sửa khi đã có khách cũ để đối chiếu.

## Always visible

The line says what was changed, for example "Đã tự sửa biển số hóa đơn: 10007 → 10001". What the AI read is kept (`raw.photo_read`). A person can still change it.
> Luôn hiện app đã sửa gì, và giữ lại bản AI đọc ban đầu.

## Steps

1. Matching and tests: `check.ts`, `check.spec.ts`.
2. Corrections and saving, and telling them apart from a person's correction (`withEdits` compares saved with read): `ledger.service.ts`, tests.
3. The grey note on the line: `review.service.ts`, `ledger.ts`, `LedgerPage.tsx`, Chrome check with fake data.
4. All checks, `HANDOFF.md`, `he-thong.html`.

## Risks

- **Bike type is a weak sign:** many bikes of one day are the same model. So it only counts together with the same money, and only when nothing else fits.
- **Plates have 4–5 digits:** two real bikes can be 1 digit apart. The same total and "only one fits" make a mix-up unlikely, not impossible. Revenue is not touched by it (money comes from the sổ thu), but the repair history could go to the wrong bike.
