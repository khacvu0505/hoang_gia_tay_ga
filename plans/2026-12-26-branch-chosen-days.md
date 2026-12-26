# Kinh doanh, one branch: look at chosen days

Status: **built 26/12, not committed.** No migration. Seen in Chrome with made-up answers, not yet with a real login.

User, 26/12: a filter by the wanted days on the detail page of Kinh doanh, to look back at how business was. Read as: the page of one branch, which could only show whole months.

## Built

1. API: `GET /sales/branch/:code?from=&to=` and `/bills?from=&to=`. Both days included, at most 366 days, not after the newest day that is over.
2. Web: a range picker beside the month picker, with quick choices. Clearing it, or "Về tháng …", goes back to the newest month. The choice is in the address, so Back and refresh keep it, and so does changing the branch.
3. Compared with as many days just before, and the same days last year. Same rule as elsewhere: only days with a sổ thu on both sides, no % under half.
4. The chart puts the days in at most 12 columns. Missing days are named, waiting money is said and never added. No KPI.
5. "Xuất Excel" makes the file of the chosen days.

## Not in this plan

The page of all branches keeps its picker "đến hết ngày" within the newest month.
