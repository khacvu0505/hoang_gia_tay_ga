# Sổ thu + hóa đơn photos → customers and their repair history

Status: **in progress (22/12).** User: go on, **leave R2 for later**. Built: steps 2a, 2b (below), off until the Drive key is set. Step 3 done in code (3a tables, 3b rules, 3c reader + saving), reading off until `OPENAI_API_KEY` is set. First real reading right (23/12). Step 4 done in code (23/12), not yet used by a person. Next: step 5. **Cheaper reading (two models) chosen 23/12, on hold until the client accepts the cost**, see "Cheaper reading". Not for the 22–23/12 demo.

## Goal (user, 22/12)

Branches upload photos of the day's sổ thu page and hóa đơn to Google Drive before midnight. A job (00:30, again at 7:00) reads the
previous day's photos. Data that surely matches is marked **Confirm**; anything wrong or not matching is **Draft**, for the
branch manager to check. Original photos go to Cloudflare R2, linked from the data. **Purpose: create the customer if new, or
add the hóa đơn to the existing customer, so their history can be seen.**

What the papers look like: `docs/HANDOFF.md` → "Sổ thu and hóa đơn". Revenue = sổ thu only; a hóa đơn never adds money.

## What exists today (checked in code)

- Reusable patterns: same-file guard by `sha256` and raw → checked → core in one transaction (`ingest.service.ts`), draft-like
  error queue with fix / ignore (`errors.service.ts`), DB lock (`prisma/lock.ts`), closed days (`BranchClosure`).
- On `feat/new_func` (22/12): **login and roles are built** (`apps/api/src/auth/`: owner = everything, manager = own branch only, checked by the
  API), a timer inside the API (`reports/reports.timer.ts`), the page Cần xử lý that managers already use, and Kết nối phần mềm.
- Missing: Drive, R2, photo reading, customers.
- `UploadKind` only has `attendance`. Kinh doanh is a browser-only sample.

## Flow

```
Drive (one folder per branch) ─► copy original to R2 ─► read photo to JSON ─► check + match ─► Confirm ─► customer + history
                                                                                      └────► Draft ─► manager fixes / approves ─┘
```

1. **Drive.** One folder per branch, e.g. `CN17 - 120 Nguyễn Xí`, with `Sổ thu` and `Hóa đơn` inside. The **folder tells the branch**,
   because the paper does not clearly show it. Each branch can open only its own folder. The app gets view-only access: the folder
   is shared with a service account's email (Google's documented way, no admin rights needed).
2. **Copy to R2 first**, then read. If reading fails, the original is still safe. Both sổ thu and hóa đơn are kept. Private bucket;
   the app shows a photo through a short-lived link, only to a logged-in person allowed to see that branch.
3. **Read** with a vision model (OpenAI gpt-6.2-sol, kept behind one small module so it can be swapped) into a fixed JSON shape. Unreadable = empty + "unclear", never a guess. The raw answer
   is stored unchanged with the model name, so a later re-read can be compared.
4. **Check + match** by plain code (rules below), not by the model's own opinion of how sure it is.
5. **Save.** Only Confirm (by rule or by the manager) creates or updates a customer. A Draft never touches customers.

**Time (user, 22/12):** main run **00:30**, second run **7:00** for late photos, results ready before 8:00 so managers can approve
before the 8:30 report. Reading in batch is half price; most batches finish within 1 hour but the limit is 24 hours, so what is
unfinished at 7:00 is read directly, and late photos are read directly too. Every run also looks back 7 days. Late photos are
accepted and marked "gửi trễ". After 7:00 a photo waits for the next 00:30 run, or someone presses "Chạy lại" for that branch-day.

## Confirm or Draft

**The page (money):** sum of TM = written TM, sum of CK = written CK, and TM + CK = Tổng thu. If not, **every line of the page is Draft**,
because we cannot know which amount is wrong.

**Revenue counts Confirm lines only.** Next to it the app always shows "chưa tính: N dòng, X tr chờ duyệt", so a low number is not
mistaken for a bad day. A day is "Đã chốt" when no Draft is left.

**A "Bill" line + its hóa đơn:** Confirm when all are true:
- exactly one hóa đơn of the same branch and day fits the line;
- plate, phone and amount are equal on both papers;
- the item lines add up to the hóa đơn total (no written total is fine if the items equal the sổ thu amount);
- the page adds up; the phone is a valid Vietnamese number; the date on the paper is the expected day.

**A line without a hóa đơn** (normal, not an error): there is no second paper to compare with. Confirm when the page adds up and two separate readings agree
on plate, phone and amount. Else Draft.

**Always Draft, with the reason shown:** Bill line without a hóa đơn photo · hóa đơn that is not in sổ thu (every payment must be there) · different amount / plate /
phone · unclear or missing plate, phone or amount · two hóa đơn fit one line · wrong date · possible duplicate photo of one hóa đơn.
Seen on the sample page: a "Bill" line with no plate and no amount, and a phone that does not start with 0 → both Draft.

**No sổ thu at 7:00:** the branch shows "Chưa gửi sổ thu" in Cần chú ý (not on a closed day). The app can report this, not prevent it.

## Customers

- **Customer = phone number**, company-wide (one history across all branches). **Bike = customer + plate**: the sample page has one
  phone with two bikes, and plates are written without the province part, so a plate alone is not a safe key.
- No phone: the payment is kept, no customer is created.
- Known plate with a new phone (bike sold, family member): Draft, the manager picks "same customer" or "new customer".
- History shows each visit: date, branch, bike, work done, amount, notes about worn parts, original photo. Small jobs from sổ thu are
  included too, not only hóa đơn.
- A name already typed by a person is never overwritten by a reading.

## Database (new; I write the migration, the user runs it)

- Done (step 2a): `raw.photo`, `core.photo_folder`.
- Written (step 3a, `20261223100000_ledger`, only adds): `raw.photo_read` (answer unchanged, tokens for the cost limit) · `core.ledger_page`
  (one photo of the sổ thu; a day can have several) · `core.ledger_line` (TM, CK, plate, phone, status, reasons) — **the only source of money** ·
  `core.repair_bill` + `core.repair_bill_item` (linked to its line) · `core.customer` (phone, unique) · `core.vehicle` (customer + plate) ·
  `core.review_log` (who changed what).
- Money is in full đồng (the paper is in thousands: ×1000 when saving; `photo_read` keeps the paper's number).
- To handle in step 3b: a page photographed twice has another sha256, so a second page with the same rows for one branch-day must be Draft,
  or the money counts twice.
- To handle when customers are first written: `demo-reset.sh` and `cloud-reset.sh` clear the branch tables but not `core.customer`.

## Steps (each one approved and finished before the next)

0. **Reading trial, no app changes.** A script reads real photos and I compare them with the paper. Starts with the 8 sample photos
   (reading only). Matching needs 2 branches × 3 days with sổ thu **and** all hóa đơn of the **same day**.
   Proposed pass mark: no wrong line marked Confirm; ≥ 80% of lines Confirm without help. Compares 3 models and gives the real cost.
1. **Login + roles: done** on `feat/new_func` (`plans/2026-12-22-users-login.md`). Left: the manager may open the two new pages, own branch only.
2. DB tables + finding new photos on Drive. **R2 is left for later (user, 22/12)**: photos stay on Drive, so nobody may delete them there until
   R2 exists; `raw.photo.drive_id` is what a later copy needs.
   - **2a done:** `raw.photo`, `core.photo_folder` (`20261223000000_photos`, run on the user's machine 22/12); `apps/api/src/photos/` = Drive reader +
     `scan()` (7 days back, same picture kept once by Drive's own sha256, a problem in one branch does not stop the others). Tried on the real
     test folder with a fake database: 8 of 8 photos, second run adds 0.
   - **2b done:** Kết nối phần mềm → card "Sổ thu, hóa đơn" → drawer "Thư mục ảnh" (folder link per branch, checked on Drive before saving;
     "Quét ngay"; what went wrong in the last run), timer 00:30 / 7:00. Owner only. Off until `GOOGLE_DRIVE_KEY_FILE` is set: the card then looks
     as before. The last run is kept in memory only (gone after a restart). **Used for real 23/12 00:08** by the user: folder on CN01,
     "Quét ngay" saved 8 of 8 photos (1 sổ thu, 7 hóa đơn), sha256 equal to the originals. The timer has not been seen running yet.
3. Reading + check + match, with tests for each Draft reason.
   - **3a done 23/12:** tables (above), migration run on the user's machine.
   - **3b done 23/12:** `apps/api/src/photos/check.ts`, plain functions, 18 reasons, tests in `check.spec.ts`. On the saved real readings it gives the
     same result as the trial (10, 11, 10 of 12 on the pretend day). Added to the rules above:
     - page photographed twice (same day + same income, or half of the lines equal) → the later one is Draft, `page_twice`;
     - the paper's day must be the upload day or up to 7 days before it; a hóa đơn day that cannot be read is accepted when plate, phone and
       amount are equal, another day is not;
     - an entry over 500 million đồng is a misreading (or a shop writing full đồng) → Draft.
     - Known gap: a line without hóa đơn is Confirm when two readings agree, so the same misreading twice passes (seen once in the trial on a phone).
     - Ask the client: with two pages in a day, does each page have its own total? A page without a total is all Draft.
   - **3c done 23/12:** `reader.ts` (OpenAI, `store: false`), `reading.service.ts` (after each scan, 4 at a time, page twice,
     hóa đơn once), `ledger.service.ts` (saves; never changes what is confirmed or what a person decided). Off without `OPENAI_API_KEY`; stops at
     `PHOTO_READ_LIMIT_USD` a month (default 10, set by the user 23/12; at most 4 calls already on their way can go over it). An outage is tried
     again at the next scan; a photo that cannot be read is given up after 3 failures. Status in Kết nối phần mềm → Thư mục ảnh.
     - **First real run 23/12 00:27 (user pressed Quét ngay):** 8 of 8 photos, 9 readings, 34 seconds, $0.143. Against the paper: all amounts, page
       totals and plates right, 22 of 23 phones (row 16, the one that is hard to read by eye too), all 7 hóa đơn right with their dates. 17 lines Draft
       and 0 customers, as expected: the page is dated 10/10. Saving a Confirm line and a customer has not been seen for real yet.
     - Reads directly at full price. The half-price overnight batch is still to do before all branches use it (~$250 → ~$130 a month at 25 photos).
     - iPhone HEIC photos are refused with a message ("cần gửi ảnh JPG"); converting them is still to do.
4. Page **Duyệt sổ thu**: photo on the left, fields on the right, reason in red, Lưu / Duyệt.
   - **Done in code 23/12, no approval saved for real yet:** `review.service.ts` + `review.controller.ts` (`/ledger/...`), web `pages/LedgerPage.tsx` + `ledger/`.
     Owner: every branch; trưởng cửa hàng: only their own. The menu item shows only when at least one photo was read.
   - A person can: correct and approve a line, approve several as read (all or none), leave a line out, reopen it, set the page's day, join or take
     off a hóa đơn, remove a loose hóa đơn. Every step is in `core.review_log`; the nightly job never undoes a person's choice.
   - Each reason says what is wrong, with the hóa đơn's value beside it; "Xem ảnh hóa đơn" is on the line and the photo shows when the line is open.
   - To approve: an amount and the page's day are needed. A phone or plate may be empty (then no customer / no bike); if given it must be valid.
   - Reopening deletes the customer or bike that only that line had made, so a wrong phone does not stay.
   - The photo comes from Drive through the API (only for that branch), so nobody needs to be let into the Drive folder. Photo gone from Drive = not shown.
5. Page **Khách hàng**: search by phone or plate, history, photo.
6. Kinh doanh uses sổ thu (per day, no hourly numbers); "Số hoá đơn" → "Số lượt thu"; Cần chú ý gets "chưa gửi sổ thu" and "N dòng chờ duyệt".

## Cheaper reading (direction chosen by the user 23/12, nothing built or tested yet)

Reason: about $130–150 a month (strong model for every photo, overnight batch) is hard to sell to the client.

| Photo | Model | Times |
|---|---|---|
| Sổ thu | **gpt-6.2-sol** (strong) | always 2; it is the only source of money, so never the cheap model |
| Hóa đơn, first | **gpt-6-luna** (cheap) | 1 |
| Hóa đơn that does not match | **gpt-6.2-sol** | 1 |

1. The cheap model reads every hóa đơn. Plain code compares it with the sổ thu of the same branch and day: amount equal **and** phone or plate equal,
   exactly one line fits → linked. (Looser than today's rule, which wants plate, phone and amount all equal; the phone and plate are taken from the sổ thu.)
2. No match → the strong model reads it once more. Still no match → Draft, the trưởng cửa hàng decides.
3. A monthly limit for reading (proposed $100, the amount told to the client); when second reads reach it, the rest goes to the trưởng cửa hàng.

This differs from "cheap model first does not pay" in the trial below: there, any wrong field meant a second read; here only a hóa đơn that cannot be linked.

**Cost a month**, 22 branches, 17,000 photos, overnight batch, sổ thu 1 page a day and 2 pages on about 8 days (the 8 days are a guess):

| Hóa đơn read again | Sổ thu | Hóa đơn, cheap | Second reads | Total reading |
|---|---|---|---|---|
| 0% | ~$20 | ~$11 | $0 | ~$31 |
| 10% | ~$20 | ~$11 | ~$12 | ~$43 |
| 30% | ~$20 | ~$11 | ~$35 | ~$66 |
| 50% | ~$20 | ~$11 | ~$58 | ~$89 |
| Strong model for everything | ~$20 | – | ~$117 | ~$137 |

- Worked out from the token cost of the 8-photo trial; prices checked again 23/12 on the OpenAI pricing page (batch = half price). Batch price per photo:
  sổ thu ~$0.0235 (two reads), hóa đơn ~$0.0072 strong, ~$0.0007 cheap. The real share of second reads is **unknown**.
- Running the app online, $10–15, is extra and was not checked again. For the client (user, 23/12): "AI reading about $100 a month, depending on the number of photos, to be confirmed after a trial", the app separate.
- Today's code still reads everything with the strong model at full price: about $270 a month at this volume (stopped by the $10 limit).
- To check: one sample page has 17 rows, but 25 photos a day means about 24 hóa đơn. More rows or pages cost more.

**Known weak points:** gpt-6-luna read 7/7 hóa đơn amounts, but 13/23 plates and 19/23 phones over both papers, on 8 photos. Names of parts are weak with every model.

**Small trial 24/12 (user's ok): the cheap model first did not pay on these photos.** The 7 real hóa đơn of CN01 (21/12) and CN06 (23/12), gpt-6-luna once each, the app's own
prompt, $0.0078 in all, compared with the first gpt-6.2-sol reading; matching with the rules of 24/12, nothing saved.

| | gpt-6-luna | gpt-6.2-sol |
|---|---|---|
| Total right | 6/7 | 7/7 |
| Plate right | 2/7 (4 left empty, 1 wrong) | 5/7 |
| Day right | 0/7 | 3/7 |
| Linked with no warning | **0/7** | 6/7 (the 7th has a real difference in money) |
| Cost of one hóa đơn, direct | ~$0.0011 (about 1,900 tokens out) | ~$0.0076 (about 460) |

So all 7 would be read again: about 15% dearer than the strong model alone. It pays only when under about 85% are read again. Small sample, and at least two of the photos are
small screenshots (about 870 pixels wide). The overnight batch at half price does not depend on this.

**Second small trial 24/12 (user's ok): gpt-6.1-terra is not good enough either.** Same 7 hóa đơn once, and the 2 sổ thu pages twice each, $0.069 in all, nothing saved.
- Hóa đơn: total 6/7 (one left empty), plate 3/7, day 2/7, linked with no warning **2/7** (gpt-6.2-sol 6/7). About $0.0057 each against $0.0076: only 25% cheaper,
  because it writes about twice the tokens. As a first reader it pays only when under about 25% are read again; here 4 or 5 of 7 would be.
- Sổ thu: every amount right in all 4 readings, page of CN01 the same as gpt-6.2-sol; on the page of CN06 one plate was wrong or empty in both readings and another differed
  between them, so 2 of 4 lines would wait. About $0.0071 a reading against $0.0121.
- **Claude Sonnet 5.6 (effort medium), same photos and prompts, $0.175 in all, nothing saved: reads about as well, costs more.** Hóa đơn: total 7/7, plate 6/7 (gpt-6.2-sol 5/7),
  day 3/7 (same), linked with no warning 5/7 (6/7; the one lost had its plate left empty). Sổ thu: every amount right in 4 readings, and it read right twice the one plate of CN06
  that gpt-6.2-sol read wrong twice. A hóa đơn ~$0.0148 against $0.0076, a sổ thu reading ~$0.0177 against $0.0121. A photo is about 50% more tokens in, and about twice as many
  out for a hóa đơn, so even with short answers it stays dearer. A good spare if OpenAI is not possible, or a second opinion on the sổ thu. One run on 9 photos.
- Kept: gpt-6.2-sol for both papers. The way to pay less is the batch (50%) or a background request (30–40% per the OpenAI price page 24/12, conditions not read).

**Order of work:**
1. Real photos of one branch, about 3 days, sổ thu and all hóa đơn of the same day.
2. Trial script, no app change. Pass mark: no wrong link, at least 80% linked without a person. It also gives the real share of second reads.
3. Passed → a detailed plan for the user's approval: overnight batch, model per kind of photo, second read, limit. `reader.ts` has one `MODEL` today, and
   `PRICE` needs gpt-6-luna ($0.10 in, $0.50 out per 1M tokens) and the batch prices, or the limit counts wrongly.

**If it fails, or the client finds it too expensive:** staff write the printed hóa đơn number in GHI CHÚ of the sổ thu, a free OCR reads that printed number and links the
photo; the content is not read. About $20 a month for reading. Lost: details of the repair as text, the amount check between the papers. Not tested.

**Looked at and set aside:** a model on our own machine or a rented GPU (no proof on Vietnamese handwriting, and a machine to look after every night) · DeepSeek OCR (about
$4 a month for all photos, but raw text only, nothing said about handwriting, data stored in China: only with the client's consent).

## Reading trial, first result (22/12, 8 sample photos, OpenAI — the user has that key; photos sent with the user's OK)

23 plates and 23 phones (16 sổ thu rows + 7 hóa đơn), compared with a reading by eye; amounts are proven by the sums.

| Model | Plates | Phones | Sổ thu amounts | Hóa đơn amounts | 8 photos, direct |
|---|---|---|---|---|---|
| **gpt-6.2-sol** (3 runs) | **23/23 each run** | 20, 22, 21 | **16/16 each run** | **7/7 each run** | **$0.125** |
| gpt-5.6-terra | 15 | 18 | 14/16 | 6/7 | $0.228 |
| gpt-5.6-luna | 15 | 5 | 13/16 | 6/7 | $0.029 |
| gpt-6-luna | 13 | 19 | 14/16 | 7/7 | $0.011 |

- **Choice on 22/12: gpt-6.2-sol for every photo** (changed 23/12 for the hóa đơn, see "Cheaper reading"). "Cheap model first, better one for the misses" does not pay: the cheap one gets almost every photo
  wrong somewhere, so nearly all would be read twice.
- It once "corrected" a phone that is written wrong on the paper, and did not mark it unclear → its own "unclear" is not enough; keep the
  plain-code checks. Two readings that differ caught 2 of the 3 phone problems; the third is hard to read by eye too.
- **Names of the work are the weak part**: some came back empty or wrong, notes too. Give the model a list of the shop's usual jobs and parts;
  work names never decide Confirm / Draft.
- Small sample, one handwriting per paper, and matching was only tried on a pretend day (next section).

**Cost from the measured tokens** (22 branches × 30 days, overnight half price, sổ thu read twice): 25 photos per branch per day ≈ **$130/month**;
12 photos ≈ $68/month. Read directly = double. R2: about 10 GB more each month at 25 photos, under $2/month after a year. The server is extra.
The $10–15/month told to the client (meeting question 36) does not include this.

## Matching trial on a pretend day (22/12, user: "assume" the Drive photos are one branch, one day)

Offline, on the saved gpt-6.2-sol readings (`.dev-tools/match-trial.mjs`). The date on the paper was not checked.

- **Photos as they are:** 4 of 17 lines Confirm, 13 Draft, 7 hóa đơn "not in sổ thu". Correct: no plate or phone is on both papers.
- **Pretend page** (5 real small lines + the 7 real hóa đơn typed in as Bill lines): **10, 11, 10 of 12 Confirm** over 3 readings, **0 wrong Confirm**.
  Drafts were the phone written wrong in the book and one phone misread by the model.
- **7 planted mistakes, 7 caught:** amount, phone, plate, missing hóa đơn photo, same hóa đơn sent twice, hóa đơn not in sổ thu, wrong page total.
- **Limit:** the 7 Bill lines were typed, not read from handwriting, so real days will have more Drafts. The pass mark in step 0 still needs real days.

## Risks

- **Handwriting.** Amounts and plates read well in the first trial, phones mostly, work names poorly. Only 8 photos so far.
- **Personal data.** Phones, names and plates would be sent to an AI provider abroad and stored in Cloudflare. Vietnam's Personal Data
  Protection Law (91/2025/QH15) is in force since 01/01/2026 and has rules on sending data abroad. I have not read the law text or
  which rules apply to a business this size → the client should ask a lawyer. OpenAI's own data retention was not checked.
- **Photo quality / format.** iPhone HEIC photos are not accepted by the API → convert first. Upload originals, not Zalo-compressed ones.
- **Branch codes clash** between the printed form and the demo → settle meeting question 6 before creating folders.
- **Too many Drafts** makes managers approve without looking → watch the Confirm rate per branch.
- **A manager who does not review** leaves the branch's revenue too low → remind in Cần chú ý, show the waiting amount.

## Decided (user, 22/12)

- Draft money is **not** revenue. The manager of each branch **must** check and approve every Draft.
- Sổ thu must hold **every** payment. A hóa đơn is optional and depends on the shop, so a line without one is normal.
- **No KiotViet.** Sổ thu is the only revenue source.
- Runs at 00:30 and 7:00. One Drive folder per branch. Customer = phone number, shared by all branches. Login + roles come first (already built).
- The 8 sample photos show the format only; their numbers are not meant to match each other.

## Still open

- AI reading or typing in the app? The user goes on with AI reading, two models (23/12, "Cheaper reading"). Typing stays possible for a branch that gives up the paper book.

1. Real photos of one branch with sổ thu **and** hóa đơn of the same day. Matching passed on a pretend day; real days are needed before going live, not to start building.
2. Monthly budget: about $100 for reading with two models (estimate $43–66 plus room, not proven yet), the app separate — OK for the client? And may photos go to an AI company abroad?
3. Kinh doanh: change from "hôm nay đến giờ này" to "hôm qua" (sổ thu arrives after the day ends)?
