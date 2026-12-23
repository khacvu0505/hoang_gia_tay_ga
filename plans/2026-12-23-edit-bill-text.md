# Correct the text of a hóa đơn by hand

Status: **built 23/12 (approved by the user the same day), tried by the user, saved right.** To be committed by the user.

**Changed by the user 23/12: prices can be corrected too** ("chỗ giá tiền cũng nên cho sửa luôn"). So below, "amounts stay as read" no longer holds. As built:
- "Sửa hóa đơn": name and price of each item (thousand đồng, 0 = free), notes. `PUT /ledger/bills/:id`, log action `edit`. The total is the sum of the items.
- The corrected price is what the sổ thu is compared with, but such a line **always waits for a person** (reason `bill_edited`): two papers only prove each other when nobody typed one of them.
- An approved line keeps its money. The AI's own reading is kept. An item the AI missed cannot be added yet.

## Why (user, 23/12)

"Những dòng không đọc được thì cho phép người duyệt edit tay? Dòng nào trong hóa đơn ghi không ổn thì người duyệt cũng có thể chỉnh lại text?"
In the real run of 23/12, 6 item names on 7 hóa đơn came back empty. The customer's history shows these names.

## Today (checked in code)

- Sổ thu line: plate, phone, bike, work, cash, transfer and the joined hóa đơn can all be corrected before approving; old and new are logged. An approved line: "Mở lại để sửa".
- Hóa đơn: nothing can be corrected (`BillView` only shows it).
- A sổ thu row the AI missed completely cannot be added by hand. Not in this plan.

## What

- One link **"Sửa chữ"** under a hóa đơn on the page Duyệt sổ thu: one text box per item, one for Ghi chú, the photo beside it, button **Lưu**.
- Owner: every branch; trưởng cửa hàng: only their own. Works for waiting, joined and already counted hóa đơn, because it changes no money and no status.
- **Amounts stay as read.** They are the check against the sổ thu; a hóa đơn never adds revenue.
- Old and new text go to `core.review_log`. The photo and the AI's reading are kept as they are.

## Steps

1. API `PUT /ledger/bills/:id/text` `{ works: [{ no, work }], notes }`, under the branch lock, log only what changed. **Trap:** a log on a hóa đơn makes the nightly job leave it alone,
   so a text fix on a waiting hóa đơn must not stop it from being joined later: it gets its own action `text`, which the job does not count. Test for that.
2. Web: edit form inside `BillView` on Duyệt sổ thu; Khách hàng only shows the result.
3. Tests, browser check with faked answers, demo script, HANDOFF. No migration.
