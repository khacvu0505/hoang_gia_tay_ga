# "So với kỳ trước" as a chart

Status: **built 23/12 as a part of `2026-12-23-new-look-in-app.md`** (`apps/web/src/sales/CompareBlock.tsx`). The history of the drawings stays below. Clickable drawing for the user: `.dev-tools/preview/so-ky-truoc.html` (not in git, made by `.dev-tools/compare-preview.mjs`).
Look (23/12): the scooter/shopfront drawing was turned down. The user wants a dark, glowing dashboard like the Sentora demo in feel, but with other colours and our own layout: `.dev-tools/preview/kinh-doanh-toi.html` (made by `look-preview.mjs`), better, but the user wanted it nicer still. Third drawing: `.dev-tools/preview/kinh-doanh-son-mai.html` (made by `lacquer-preview.mjs`): lacquer red, black and gold, one big panel instead of many equal cards, wide Archivo numbers (open-source font, not yet in the app), a KPI race of the 22 branches. Fourth drawing, from the user's own written design rules: `.dev-tools/preview/kinh-doanh-v4.html` (made by `node .dev-tools/v4/build.mjs`, checked by `.dev-tools/v4/check.mjs`): scooter dashboard at night, one tick per day of the month, dark and light, own phone layout. The leaning ticks were turned down; the user chose the smooth line ("Kiểu C", from `thuoc-thang-3-kieu.html` and `thuoc-thang-song.html`): its bottom is a round number under the lowest day, always written on the picture, not zero. The user said ok to this page (23/12) and asked for the other charts of the project too. Only Chấm công has more: the status bar, the present/total bar per branch, the late/absent line. Drawn in `.dev-tools/preview/cham-cong-v4.html` (`cc.*` in `.dev-tools/v4/`): one line per person, late in orange, absent in the text colour; a click on a day changes the whole page. Waiting for the user's review; the plan for the app comes only after that.

## Goal (user, 23/12)

A chart instead of the table: nicer, and easier to compare this period with the one before.

## What to build

The same card on Kinh doanh, and the same in the branch drawer:

1. **Five buttons in a row** (3 ngày · 7 ngày · Tháng · Quý · Năm), each with its % up or down, so the answer to all five is still visible at once. Opens on 7 ngày.
2. **One sentence** for the chosen period: this amount, the amount before, % and the dates.
3. **A chart with two bars side by side**: grey = before, blue = this period. One pair per day for 3 and 7 days, per 7 days for the month (01–07, 08–14, …), per month for the quarter and the year.
   Not per day for the month: 22/12 is a Tuesday and 22/11 a Sunday, so single days would show drops that are only weekends. Seven days in a row hold every weekday once. Pointing at a pair shows both dates and amounts above the chart, like "Doanh thu theo ngày".

The table goes away: the buttons and the sentence say the same numbers.

One chart for all five periods together does not work: 3 days is 831 tr and a year is 96 tỷ, so the small ones would vanish.

## How

- API: `GET /sales/compare` also returns, per period and branch, the pairs behind the totals: per day (3 and 7 days), per 7 days (month) or per month (quarter, year). Same rules as now: only days the branch has in both periods, so the bars always add up to the two amounts. No migration.
- A month bar in the quarter and year is this month so far next to the same days before; the last one is not complete and its label says up to which day.
- Under half matched: the bars of this period only, with "Chưa đủ số liệu kỳ trước".
- Web: a new chart in `apps/web/src/charts/`, colours checked in light and dark with the existing palette test.
- Tests: bars add up to the totals, month ends, too little data; Chrome on desktop and phone. Docs: HANDOFF, demo script.
