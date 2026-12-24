# Same plate, other phone

Status: **done (approved and built 23/12), not committed yet.** No migration.

## Why

The sổ thu has only the last 4 or 5 digits of a plate, so two bikes can share one. The warning "Biển số này từng đi với số điện thoại khác" came on every such line, and most need nothing.

## What

1. `other_phone` only when the new phone differs from a known one in **1 or 2 digits** (probably misread). More = another customer, no warning, so the line can be approved by itself.
   Lost on purpose: a phone misread in 3 or more digits. The hóa đơn or the second reading still catches most of those.
2. The warning says the old number and bike (`near` in `GET /ledger/pages/:id`). An old warning without a close number is dropped when the page is shown.
3. On the customer: "Biển số 28413 còn có ở khách … ›" (`alsoAt` in `GET /customers/:id`).

Not changed: one customer per phone, nothing is joined. A "Gộp khách" button only if the client asks.
