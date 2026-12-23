# The new look (v4) in the real app

Status: **done 23/12 (all 8 steps), not committed, waiting for the user's look.** The user pasted the v4 design rules again and asked to check all UI and animation and rebuild it. Asked where: "Làm thẳng vào app". Asked about Thước tháng: keep the smooth line (Kiểu C).
Drawings: `.dev-tools/preview/kinh-doanh-v4.html`, `cham-cong-v4.html`. No migration, no database write.

## What the audit found (23/12)

- 13 pages. Three have a grey gradient box as header, ten a bare title, each written by hand.
- Almost no motion: only what antd brings. Nothing on entering a page, on a filter change or on numbers.
- Charts: four Recharts (stacked columns, running total vs KPI, late/absent lines), one KPI bar with a marker, one % bar, one "present" bar. The rules say no to several of them.
- Colours: `#257de0`, `#338ced`, `#f2a600` are in the charts; the rules forbid them.
- Phone: everything behind one menu button.

## Steps

1. **API** (read only)
   - `GET /sales/compare`: each period also gives its bars (per day; per 7 days for the month; per month for quarter and year), made in the same query, so bars always add up to the totals.
   - `GET /sales/days`: also `earlier`, the 28 days before the month, for "same weekday last week" and "5 same weekdays". `days` stays this month only.
   - `GET /dashboard/days?brand=`: attendance per day of one brand.
2. **Base**: colours, Saira for numbers (`@fontsource-variable/saira`, OFL), one stylesheet `apps/web/src/look/look.css`, page header, tick loader, motion helpers. Dark by default, one button to change to light.
3. **Shell**: sidebar as in the drawing (search on top, account and light/dark at the bottom), no top bar on wide screens; phone gets a bottom bar with 4 items.
4. **Kinh doanh** as drawn. Kept from today: day picker, waiting lines, "Sửa chỉ tiêu", visits and missing days in the drawer.
5. **Chấm công** as drawn, plus: lists of people open from the numbers, "Cần chú ý", range and week view, "Trễ nhiều nhất". Few people (at most 4 late or absent in a day): small columns instead of a jumping curve.
6. **Tổng quan** and the other pages: same header, colours, motion and loading.
7. Remove what nothing uses any more: Recharts, the card layout editor (the rules say no row of 5 cards; the panel shows the same five numbers) and its drag library.
8. Tests, Chrome at 1440 / 1024 / 390 in both themes, two rounds of looking; docs.

## Rules that stay

- Orange only for this period, the chosen item and the main button. Green and red only for up and down, with an arrow. Logo red only on the logo.
- "Cần gọi ngay" = more than 10% behind today's level. Still a guess, said on the page.
- All motion is off with `prefers-reduced-motion`.

## Result (23/12)

- API 320 passed + 2 skipped, web 112, seed 15; lint and build clean. 14 pages × 3 widths × 2 themes and six rounds of use in Chrome: no fault left.
- Round 1 of looking, fixed: too much orange in links, blue / red / green tags, the often-late people said twice, 32 px buttons on phones, the customer table on phones.
- Round 2, fixed: menu labels cut at 1024, pages without data had no title, lone full stops on Tổng quan, "cần hỏi lại khách" on screen, link broken over two lines.
- Bugs found and fixed: Tuần → Ngày crashed the page (the moving values had another length); "Trễ nhiều nhất" was cut to 50 people before the brand filter.
- Not checked: the page with the real API after login (a login writes a session row).

## Later the same day: names in the branch table of Chấm công

Drawing `.dev-tools/preview/bang-cham-cong.html`, the user said ok. The table showed how many, not who. Now: Có mặt, then the names under Vắng, Trễ, Về sớm / thiếu giờ ra, at most 3 in a cell.
New group "Về sớm hoặc thiếu giờ ra" (before, those branches were under "Đủ người, đúng giờ"); branches with nothing to see are one line that opens.
The people of the day are loaded once (`GET /dashboard/people?date=`) and used by both the table and the drawer. No API change.

## Shorter sentences and clearer names (user, 23/12)

The user asked what "Lượt thu" and "Cần gọi ngay" mean, so a client would too. Now: "Doanh thu hôm qua", "Số lượt khách hôm qua", "Chậm nhiều". A sentence says only what the numbers beside it do not.
The branch table has a column "Đạt KPI" and one line with the level needed that day, so a reader sees why a branch is in its group.
