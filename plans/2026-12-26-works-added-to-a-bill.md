# Works added to a hóa đơn after its first sum

Status: **built 26/12, not committed.** No migration, the question to the AI did not change.

User, 26/12: after the sum more works are added, the total goes up and counts as revenue.

## Found

Hóa đơn 015: first sum 3359, "Nhớt Máy + 180", "Nhớt Láp + 90", last total 3629. The AI read all of it, but put the added works in the notes, so the items made 3359 and the app said `bill_total`.

## Built

1. `withAdded`: "work + amount" in the notes becomes an item, only when all items together are then exactly the written total. No proof = nothing changes.
2. Saved hóa đơn get the missing items at the next scan, from the reading that is there. Not where a person corrected the prices before.
3. Revenue still comes only from the sổ thu. The amount is never filled in there by itself: the paper does not say cash or transfer.
