# Kinh doanh — sample page (bản phác, fake numbers)

Status: **approved and done 2026-12-20** (B, default answers: 10–15 tr/branch/day, Sundays open, extras as questions).

Why: the user wants the client to *see* the sales module before KiotViet is connected. The design doc defines it as
"Doanh thu theo ngày/chi nhánh, tiến độ KPI, chi nhánh cao/thấp nhất" (module table), fed by KiotViet daily totals per
branch.

## Approach (recommended: B)

- **A. Full slice** like attendance: fake invoices → new DB tables (migration) → summary → API → page. Shows the real
  pipeline, but ~1 day, a migration, new reset numbers, and it would be built on guesses about KiotViet.
- **B. Sample page only (recommended)**: the numbers are made in the browser by a small seeded generator (same numbers
  on every load), **no DB, no API, no reset change**. Every screen of it says **"Bản phác — số liệu giả, chưa nối
  KiotViet"**. When KiotViet is connected, the page keeps its layout and swaps the generator for the API.

## Page (B)

Data: 22 real branches (names from the seed), December 2026, one revenue total + invoice count per branch per day,
Sundays open (a guess). Scale is a guess too (about 10–15 tr/branch/day, like the 245,8 tr sample in the client's PDF;
the design doc assumes ~2 000 invoices/day). Monthly KPI target per branch: fake.

1. Banner + "Bản phác" tag; date = same latest day as attendance (19/12 or 21/12).
2. KPI cards: doanh thu ngày (vs previous day), doanh thu tháng đến nay, **% KPI tháng** vs "đúng tiến độ" (day 19 of 31
   → 61%), số hóa đơn, giá trị TB/hóa đơn.
3. Chart: revenue per day for the chosen range (reuses the quick date choices); split by the 3 brands.
4. Branch table (22 rows): doanh thu ngày, tháng, KPI, **% đạt** with red/yellow/green vs pace; filter by brand.
5. "Cao nhất / thấp nhất": top 3 and bottom 3 branches by % KPI.
6. Tổng quan: the dashed "Kinh doanh" block shows 3 headline numbers + "Bản phác" tag + link.
7. Menu: "Kinh doanh" clickable, tag "Bản phác" instead of "Sắp có".

## Not included

Products / categories, salespeople, debts, returns: not in the design doc → questions for the meeting (added to the
demo script part 8).

## Checks

Unit test for the generator (deterministic, totals add up, KPI %); web tests, lint, build; browser screenshots
(light/dark/phone); demo script part 8 updated.

## Done (2026-12-20)

As planned (B). Files: `sales/sampleSales.ts` (+ test), `sales/useSampleSales.ts`, `charts/SalesChart.tsx`,
`pages/SalesPage.tsx`; Tổng quan block; menu "Kinh doanh · Bản phác". KPI progress shows one decimal (61,0% vs 61,3%)
so "Hơi chậm" never sits next to two equal-looking numbers. Phone: brand filter scrolls inside the card.
Demo script part 8 + answer table rows 15–16.
