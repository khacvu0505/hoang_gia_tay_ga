# Khách hàng: show visits without a phone, by plate

Status: **built 24/12 (approved by the user the same day), one row per plate over all branches.** Not committed.

## Why (user, 24/12)

"Nếu không có số điện thoại và tên cũng được, 2 cột đó sẽ hiển thị không có, còn vẫn phải show theo biển số xe."
The first real photos (CN01, 21/12) have 3 approved lines, all with a plate and none with a phone, so Khách hàng is empty.
This changes the decision of 22/12 "customer = phone number": it stays for lines with a phone; lines without one are shown by plate.

## What the user sees

- The list also has one row per plate of **approved** lines without a phone: Điện thoại "không có", Tên "không có", plate, bike, last visit, visits, paid.
- A click opens the same history: visits, branch, work, hóa đơn, photos. No name to edit, no bike to add, no delete: there is no person to keep it on.
- Same plate = one row, over all branches. **Plates have no province part (4-5 digits), so two bikes can share a row**: the detail says so, and names every bike type and branch.
- A phone customer with the same plate is never joined by itself; each side links to the other ("Biển số này còn có ở khách …"), as today.
- Searching by plate finds both. The number of khách counts both.
- A line with neither phone nor plate stays out; it is in the sổ thu only.

## How

Read only: **no migration, no new rows in `core.customer`**. The 3 lines of today show at once, and when a line is reopened and gets a phone, it moves to that customer by itself.

1. API `customers.sql.ts`: the list = phone customers UNION ALL approved lines with `customer_id IS NULL AND plate IS NOT NULL`, grouped by plate. `id` and `phone` may be null; same order, search and paging.
2. API `GET /customers/plate/:plate` (4-5 digits), same shape as `GET /customers/:id`; `alsoAt` in both directions. Same rights as the page today.
3. Web: list (table and phone), drawer, link `#/customers?plate=10002`, "Xem khách hàng" on an approved sổ thu line without a phone.
4. Tests: fixed rows (two branches one plate, a phone customer with the same plate, draft and removed lines, search, paging), web helpers. Chrome with made-up answers.
5. `docs/HANDOFF.md`, `docs/he-thong.html`, `docs/demo-script.md` where they say "khách = số điện thoại".

## Not changed

- ~~A line without a phone still waits for a person.~~ Changed the same day by `2026-12-24-auto-approve-matching-lines.md`: a missing phone does not hold a line back. It counts, makes no customer, and is shown here by plate.
- Adding a customer by hand still needs a phone. Revenue.

Also built: the plate in `/customers/plate/…` is cut in Nhật ký hệ thống (`log/mask.ts`).
