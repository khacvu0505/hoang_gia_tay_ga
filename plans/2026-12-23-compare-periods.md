# Kinh doanh: this period against the one before

Status: **done (approved and built 23/12), committed.** The older sample days are not in the user's database until they load them (step 3).

## Goal (client, told by the user 23/12)

See how sales went: last 3 days against the 3 before, last 7 against the 7 before, this month / quarter / year against the last one.

## What exists

- `GET /sales/days` sends one month only (the month of the newest day that is over). Kinh doanh compares one day with the day before.
- Local data: December 1–22, all 22 branches. Before December only 3 single visits, so month, quarter and year have nothing to compare with.

## What to build

One card "So với kỳ trước" on Kinh doanh, under the four number cards. Five rows, all visible, nothing to choose:
period (with its dates) · this period · the one before (with its dates) · up or down in %.
The same table for one branch in the branch drawer.

### Rules

1. The end is the day chosen on the page (default: the newest day that is over), never today.
2. **Same length:** 01–22/12 against 01–22/11, not against all of November. Quarter: day N against day N. Year: the same calendar dates.
   A day that does not exist in the earlier period (31/12 against November, 29/02) is left out of the %.
3. **Same branches, same days:** the % counts a branch's day only when it has a sổ thu on the matching day too (the rule Kinh doanh already has for one day).
   Otherwise a missing page or a new branch reads as a drop or a rise. The two amounts shown are these matched amounts, so the % can be checked by hand.
4. Fewer than half of this period's branch-days matched → no %, "Chưa đủ số liệu kỳ trước". (Half is my guess.)
5. Some left out → small line "tính trên X/Y ngày sổ".
6. Approved lines only, as everywhere.

### Steps

1. API `GET /sales/compare?date=YYYY-MM-DD` (owner only): the matching in one SQL query, per branch and period; the page adds the branches up. Tests on fixed rows (month ends, leap day, missing pages, new branch).
2. Web: the card and the drawer table, tests, check on desktop and phone.
3. Sample data (`packages/seed`): one line per branch and day from 01/01/2025 to the end of last month, so every row shows a number in the demo. Marked as sample as today. December stays the same. Its own file `packages/seed/out/sales-history.sql`: `pnpm demo:reset` loads it, or load it alone (safe to run again, nothing else changes).
4. Docs: HANDOFF, demo script.

No migration.

## Limits

- Real use: a real month comparison needs about 2 months of sổ thu, a quarter about 6, a year about 2 years, unless the client gives old numbers.
- 3 days against 3 days mixes weekdays and weekends, which sell more. 7 against 7 does not have this problem.
- Tết falls on other dates each year, so the year row is less fair around January and February.

## Added 23/12 (user): the month in sight at once

The month row is also shown under the month's revenue on Kinh doanh and Tổng quan (`MonthBefore.tsx`), same numbers. Status: done, committed on `feat/new-feature`.

## Old revenue

Answered by the user 23/12: the client has no Excel, only photos of the old sổ thu. Backfill comes later, as its own plan; first ideas are in `docs/HANDOFF.md`.
