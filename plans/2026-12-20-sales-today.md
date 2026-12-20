# Kinh doanh sketch — follow the real today (partial day)

Status: **done 2026-12-20**, approved ("ok làm theo đề xuất đi").

- Sales no longer use the attendance date (`/dashboard/meta`); the newest sales day is the **real today**.
- Today is **partial**: full-day sample × share of opening hours passed (assumed **8:00–20:00**, to ask the client).
  Before 8:00 → 0 ("chưa mở cửa"). Re-computed every 5 minutes while the page is open.
- Today vs **yesterday up to the same hour**. KPI pace, forecast and "cần/ngày" count today as a part day
  (day 20 at 14:00 → 19,5 days passed).
- KPI carry-over base stays **12/2026** (constant), so it does not move when the month changes.
- Attendance (Chấm công) is unchanged (19/12).
- Demo script part 8: point-at descriptions instead of fixed sales numbers.

Checks: unit tests (open fraction, partial day, pace), lint, build, browser (today label, comparison, picker), no server writes.

## Done

As planned. Extra: equal-looking reached/pace (same with one decimal) counts as on pace; Tổng quan header names both
sources ("Chấm công mới nhất: 19/12 · Bán hàng (mẫu): hôm nay, đến hh:mm"). Browser at 16:19: today 19,7/31 days,
"so với hôm qua cùng giờ", 21/12 disabled in the picker, past dates full-day; 0 server writes.
