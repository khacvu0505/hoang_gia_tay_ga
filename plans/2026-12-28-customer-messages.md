# Marketing: messages by days since the last repair, through Zalo OA

**Status:** approved 28/12 with three answers (see the end). Steps 1 and 2 built and committed 28/12 (`b5c6b4e`), migration run on this machine. Step 3 committed (`87d9b44`). Steps 4 to 9 built 28/12, not committed; sample data loaded by the user. Migration of step 9 (`20270105000000_message_hour`) run on this machine and the API restarted by the user 28/12. Left: the user tries the page on the real API. Real sending waits for the OA.

Drawing: `.dev-tools/preview/nhan-tin-zalo-3-kieu.html`, layout 1 "Theo khách" (chosen 28/12). Zalo facts, prices, error codes and sources: `docs/HANDOFF.md`, "Việc tiếp theo", first item.

## What was found (28/12, code and local databases, read only)
1. **The third party is not needed to start.** An approved sổ thu line has the customer (`LedgerLine.customerId`) and the page has the day (`LedgerPage.date`). "Last repair" is already calculated that way in `apps/api/src/customers/customers.sql.ts`.
2. Three of the four groups come from that day: vừa sửa xong, tới hạn bảo dưỡng, lâu chưa quay lại. Only "chưa từng sửa xe" needs the third party, and it is never sent to.
3. Local sample data: 10,226 customers, 10,224 of them with the last repair in 12/2026, newest day 22/12. **The groups of 3 and 6 months are empty today**; the page needs older sample visits to be shown.
4. The timer to copy: `apps/api/src/reports/reports.timer.ts`, with one row per sending made before it starts, so two servers do not send twice (`reports.service.ts`, `sendPlanned`).
5. The Zalo in the app is a Bot for the daily report. It cannot write to customers. No OA exists yet.

## Can be built now / has to wait
| Now | Waits for |
|---|---|
| Page, form, Nháp / Đang chạy, groups from the sổ thu, list of the next sending, history, "Ngừng gửi cho khách này", the timer | |
| A **trial sender**: does everything except calling Zalo, marks the row "Chạy thử" | Real sender: OA, its keys, approved templates |
| | Import of customers and status: API documents of the third party |
| | Promotions: consent of the customers |

## Rules
- Day to send = last approved repair + the wait (1 day, 3 months, 6 months). A new repair starts the count again.
- Only people whose day is **on or after the day the message went live** (agreed 28/12). Nháp then live again: counts from the new day.
- **Late approval:** a sổ thu approved a few days late would miss its day. Still sent up to **3 days** late, then skipped (user, 28/12).
- One message, one customer, one repair = once (unique key in the database).
- At most one message a day for a person; the shorter wait goes first, the other can still go the next day (inside the 3 late days).
- **Start and end (user, 28/12):** every message has a start day (default tomorrow) and an end day that may stay empty. The end day itself still sends; after it nothing goes out, not even late ones. The first sending is the later of the start day and the day after pressing "Chạy". States: Nháp, Sắp chạy, Đang chạy, Đã kết thúc. Once started, the start day is locked; the end day can still change.
- Off means off: nothing that still waits is sent.
- The row is written before sending. If the app stops in between, it says "Không rõ" and is not sent again: one missing is better than two.
- Trial rows never count as sent. **Connecting the OA turns every message back to Nháp**, so nothing starts by surprise.
- Phones are partly hidden on the page and never written to the technical log.

## Data: one migration, the user runs it
- `customer_message`: group, wait (number, day / month), template, start day, end day (may be null), live from (null = Nháp), who pressed Chạy.
- `message_send`: message, **phone**, day of the repair, day of sending, trial or real, state (sending, sent, delivered, failed, left_out), reason, Zalo's `message_id`, price. Unique on message + phone + day of the repair + trial.
- `message_stop`: phones that get nothing any more ("Ngừng gửi cho khách này").
- **By phone, not by customer (changed while building):** reopening a sổ thu line deletes the customer and approving it again makes a new one (`review.service.ts:432`, `ledger.service.ts:78`). By customer, a person could get a message twice, or again after asking to stop. No existing table changes.
- If the day of a repair is corrected after sending, the same message is held back for 3 days, so it does not go out twice.

## Steps (one at a time, tests after each)
1. **Rules without a database:** `apps/api/src/messages/due.ts`: day to send (31/08 + 6 months), live from, late limit, one a day. Tests first.
2. **Migration** and the query of due customers, tested with fixed rows like `customers.sql.ts`. The user runs the migration.
3. **API** `/messages` (owner and Kế toán): list with counts, add, change, run, back to Nháp, next sending, leave one out, history.
   Built as: `GET /messages` (all numbers of the page), `/messages/first` (question before running), `/messages/next` + `PUT /messages/:id/next/:customerId` (tick beside a name), `/messages/history`, `/messages/stops`; `POST /messages`, `PUT /messages/:id`, `/run`, `/stop`. Every change is in Nhật ký hệ thống. Decided while building:
   - Templates are three examples in `templates.ts` (thanks, service, voucher). In trial mode all three may run, since nothing is sent; with the OA a template needs its Zalo id.
   - Once a message had anybody on a list, its group and template are fixed (the history names them): make a new message.
   - The list of a day is counted again at sending, so a sổ thu approved in the evening still counts.
   - "n khách đã quay lại" from the drawing is left out until real messages are sent: after a trial it would say nothing.
   - Phones leave the server partly hidden.
4. **Timer and trial sender.** The sender is one small interface; the real one comes later in its place.
   Built as `sender.ts`, `sending.service.ts`, `messages.timer.ts`:
   - The list is fixed at 9:00: a sổ thu line approved later waits for the next day, so nobody gets a message without having been on the list first.
   - Server off at 9:00: it sends when it is back before 12:00, else the people are on the list of the next day.
   - Every 20 people it looks again: a message moved to Nháp, or a person who asked to stop, gets nothing more.
   - No answer from Zalo = "Không rõ", never sent again, and a line in Nhật ký hệ thống.
5. **Page** `#/messages`: rows by group, box "9:00 sáng mai", switch, question before running.
6. **Windows:** form with preview, list, history, message as in Zalo. Computer and phone, loading frame.
7. **Older sample visits** for the 3 and 6 month groups, only in the sample data script; the user runs it. `scripts/demo-reset.sh` and `cloud-reset.sh` must also empty the three new tables: they do not hang on `core.customer`.
   Built as `generateOldVisits` + `lessVisits` in `packages/seed/src/sales.ts`: about 11 customers a day over 13 months, so 6, 9 and 12 months have people too; revenue of the old days does not change. `out/old-visits.sql` adds only these customers to a database in use, so no reset is needed.
8. **Documents:** HANDOFF, demo script, `docs/he-thong.html`.

9. **An hour for each message (user, 28/12, after seeing the page: "phải theo chiến dịch setup").** Replaces the one fixed hour.
   - Column `send_hour`, full hours 8 to 20, default 9. Migration `20270105000000_message_hour`, only adds; the user runs it **before** the new API starts.
   - The day's list is made for all messages together (one a day per person, shorter wait first), then each hour sends its own part. A sổ thu approved, or a message changed, after its hour waits for the next day.
   - Server off at the hour: sends when back within 3 hours, never at 22:00 or later (Zalo's limit for promotions).
   - The first sending stays tomorrow at the earliest.
   - Box on top: the nearest sending of the running messages, with its hour and names. **Nothing runs: no hour and no "0 khách"**, only a sentence. The list and the question say the hour of their message.

Later, own plan each: real OA sender with delivery status; import from the third party.

## Not in this part
Writing or approving templates in our app (done at Zalo), chat, promotions, one-time sending to old customers.

## Checks
`pnpm -r test`, `pnpm -r lint`, web build; Chrome at computer and phone sizes with faked answers; no press on anything that writes to the database.

## Answers of the user (28/12)
1. Start now with the trial sender: yes.
2. **Kế toán also sees the page and can set it up**, the same as the owner.
3. Up to 3 days late: yes. New: a start day, and an end day that is optional.
