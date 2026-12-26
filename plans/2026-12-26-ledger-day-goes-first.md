# The day of the sổ thu goes first

Status: **built 26/12, not committed, not tried for real yet.** No migration.

User, 26/12: when the sổ thu has a day, a hóa đơn read with another day takes it; "Chỉ cần kiểm tra ngày" is not shown and the line counts without a click.

## Found

The page of 18/12 (CN02) was sent 26/12, 8 days later. Only 7 days were believed, so every line waited, although page and hóa đơn agree.

## Built (`check.ts`)

1. An older day counts when both readings of the page say the same day, it is real, not to come, and under 180 days old (a guess: a misread year is about a year away).
2. Same plate and money: the hóa đơn takes the day of the sổ thu, also with another phone or model, and also when several hóa đơn agree on another day.

## Still a person

- No day on the page, a day to come, older than 180 days, or two readings with different days and more than 7 days late.
- The two readings of the page differ, and more hóa đơn agree on one other day.
- Other warnings (money, phone, plate). A day a person typed on a hóa đơn stays.
