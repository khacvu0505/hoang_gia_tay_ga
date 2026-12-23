# Demo 2: photo → approve → customer history → Kinh doanh

Status: **built, waiting for the user's review (23/12).** All 7 steps written; the user asked to do the rest in one go and review once. Not tried yet: real saves, `pnpm demo:reset` with the sample sổ thu, reading the demo papers.

## Goal (user, 23/12, after meeting the client on 22/12)

The client's list: chấm công · tính lương · kinh doanh, hóa đơn · quản lý khách hàng (repair history) · báo cáo.
**Focus of the next demo: hóa đơn, kinh doanh, khách hàng** (create a customer, keep the hóa đơn in the customer's history if there is one), **with the
photo reading shown too**. No fixed date: ready early = shown early. In real life one person collects the papers and uploads the photos to Drive.

## The demo, step by step

1. Drive: one folder per branch, with "Sổ thu" and "Hóa đơn" inside. Put in the photos of CN01.
2. Kết nối phần mềm → Thư mục ảnh → **Quét ngay**.
3. **Duyệt sổ thu**: most lines are confirmed by themselves, one planted mistake is corrected and approved.
4. **Khách hàng**: search a phone or plate → the visit is there, with its hóa đơn and the photo. One returning customer shows older visits too.
5. **Kinh doanh**: CN01 changes from "Chưa có sổ thu" to its real amount.

## What exists (checked in code 23/12)

- Drive scan, reading, Confirm / Draft and the page Duyệt sổ thu are built. Confirming a line makes the customer and the bike (`ledger.service.ts`, `keepCustomer`).
- `core.customer`, `core.vehicle`, `core.repair_bill`, `core.repair_bill_item` exist. No customer API, no customer page.
- Kinh doanh, Tổng quan and Chỉ tiêu KPI take their numbers from `useSampleSales` (made in the browser).

**Found on the way, handled below:**
- Reopening a line deletes a customer that has no other line (`review.service.ts`, `reopen`). A customer made **by hand** would be deleted too → needs a mark.
- `ledger_page.photo_id` and `repair_bill.photo_id` are required. Sample rows without a photo are not possible, and sample rows with an invented photo would be
  sent to the reader → make both optional. Typing in the app later needs this too.
- `pnpm demo:reset` empties the sổ thu tables (through `core.branch`) but not `core.customer`.

## Steps (each one finished and shown before the next)

1. **Migration `customers`** (I write it, the user runs it). Only: `customer.by_hand` and `vehicle.by_hand` (default false; a bike added by hand would be
   deleted by `reopen` too); `photo_id` optional on `ledger_page` and `repair_bill`.
   The code that reads `photo` accepts "no photo"; Duyệt sổ thu lists only pages that have one. `reopen` keeps a customer or bike made by hand.
   **Written 23/12:** `20261224000000_customers`. A photo in use still cannot be deleted (as before). For step 2: a person who edits a customer or adds a bike
   also sets `by_hand` on the customer, because deleting a customer deletes the bikes.
2. **API `apps/api/src/customers/`**, owner only for now:
   - `GET /customers?q=` by phone, plate or name; newest visit first; number of visits, total paid, last visit;
   - `GET /customers/:id` with bikes and visits (day, branch, bike, work, amount, hóa đơn items, notes, photo). Confirmed lines only;
   - `POST /customers` (phone, name, bike, plate); a phone that exists opens that customer, never a second one;
   - `PUT /customers/:id` name, and add a bike. The phone is not changed here.
   - Total paid = sổ thu lines only. A hóa đơn never adds money.
   - **Done 23/12.** Name search ignores accents. Added to the plan: `DELETE /customers/:id`, only for a customer without any line, because a phone typed wrong
     cannot be changed. The bike is added with `POST /customers/:id/bikes`. Not called over HTTP with a real login yet: that comes with the page.
3. **Page Khách hàng** (`#/customers`, group Vận hành): one search box, a list, one main button "Thêm khách hàng"; a click opens the history. In Duyệt sổ thu an
   approved line gets "Xem khách hàng".
   **Done 23/12**, seen in Chrome with faked answers (desktop, phone, trưởng cửa hàng account). No real save tried yet. The address `#/customers?id=5` opens one customer.
4. **Kinh doanh from the DB:** `GET /sales/days` = confirmed lines per branch and day. Same page, same calculations; `useSampleSales` is replaced for Kinh doanh, Tổng quan
   and Chỉ tiêu KPI together, so they never disagree. The page shows **the latest full day**, not "hôm nay đến giờ này", because the photos come at the end of the day. A
   branch without a page that day says "Chưa có sổ thu"; money still waiting is shown beside the total. "Số hoá đơn" → "Số lượt thu". KPI targets stay in the browser.
   **Done 23/12.** A day without a sổ thu counts as 0 in the month, so the days are named in the branch's detail. Compared with the day before only over branches with
   both days. `sampleSales.ts` → `sales.ts`, `useSampleSales.ts` → `useSales.ts`.
5. **Sample data:** made-up customers and sổ thu for 22 branches from the 1st of the month to yesterday, CN01 without yesterday (that is the page read live). Clearly
   labelled as sample on screen. Loaded by the reset script, which then also empties `core.customer`. The user runs it.
   **Done 23/12** (`packages/seed/src/sales.ts`). CN02 has no yesterday either: that is the set read before the meeting. CN10 and CN18 sell too little on purpose. The file
   refuses to load when there is already a sổ thu or a customer.
6. **Papers for the demo:** I write the content (one sổ thu page of about 8 lines with right totals, 3 hóa đơn, one planted mistake, invented phones and plates); the user
   copies it by hand on real forms and takes JPG photos. Two sets: one read before the meeting, one read live.
   **Done 23/12:** `docs/demo-papers.md`. Run through the app's own rules: set A 6/6 lines confirmed, set B 7/8, only the planted one waits.
7. Tests, walk through in the browser (nothing that writes), then `docs/demo-script.md` and `docs/HANDOFF.md`. **Done 23/12.**

## Left out on purpose

- **Typing a hóa đơn on screen**: in real life the photos are uploaded by one person, so it is not needed to show the flow. Easy to add after step 1.
- Two-model reading and the overnight batch: on hold until the client accepts the cost. The demo uses today's reader: about $0.14 for 8 photos, limit $10 a month.
- HEIC photos (use JPG), tính lương (needs the client's formula), báo cáo (needs to know which ones), customer page for the trưởng cửa hàng.

## Risks

- **Live reading needs internet, the Google key and the OpenAI key** on the demo machine. The first set is read beforehand, so there is always something to show.
- **The paper's day** must be the upload day or up to 7 days before, or the whole page is Draft → write the papers again if the demo moves.
- Handwriting can be misread live. That is part of the story: the app stops and asks.
- The demo data must be invented; the 8 real sample photos show customers' phones and plates and are not shown.

## Questions for the user

1. ~~Typing a hóa đơn on screen?~~ **Decided (user, 23/12): photos only.**
2. ~~Your machine or a link?~~ **Decided (user, 23/12): on the user's machine.**
3. For later, does not block: one person for the whole company or one per branch? Do the trưởng cửa hàng still approve their own Draft lines (decided 22/12)?
