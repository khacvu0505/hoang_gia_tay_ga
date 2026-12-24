# Correctness check: numbers, saving, access (24/12/2026)

**Status:** checked 24/12. The user ran the save script on a copy: **56 ĐÚNG, 0 SAI mới, 1 SAI đã biết** (error 1); the main DB did not change. **All 3 errors fixed 24/12** (part 2). **Second run by the user on a fresh copy, after the fixes: 57 ĐÚNG, 0 SAI.** Left: part 5, which only the user can try.

**How:** the API was compiled from today's source and run on a DB session that refuses writes, without the OpenAI, Drive and Zalo keys. Expected numbers come from plain rows added up in separate code, with no SQL or function of the app.
"Laid over" = test rows added only to what the query reads; nothing was saved. Local data: sổ thu 01–22/12/2026, punches 07–20/12/2026. No customer data in this file.

## 1. Kết quả

### Số liệu

| Mục kiểm tra | Kết quả mong đợi | Kết quả thật | |
|---|---|---|---|
| Revenue of the month, 01–22/12 | 6.206.050.000 đ | same in `GET /sales/days` | ĐÚNG |
| Revenue of the newest day, 22/12 | 243.920.000 đ, 430 lượt | same | ĐÚNG |
| Every branch and day, for 11 different "today" (also the 1st and 2nd of a month, 01/01) | own sums | 44 comparisons, 0 different | ĐÚNG |
| Branch page: 22 branches by day and by month | own sums | 374 comparisons, 0 different | ĐÚNG |
| So với kỳ trước, real data: 23 days × 5 periods | own calendar and sums | 115 comparisons, 0 different | ĐÚNG |
| So với kỳ trước with an earlier month, quarter and year laid over | same | 651 comparisons, 0 different | ĐÚNG |
| Present / late / absent / early / no time out, 14 days | 2.128 person-days: 2.068 present, 197 late, 60 absent | same in the stored summary (2.437 comparisons) and in the API (135) | ĐÚNG |
| Waiting: sổ thu lines | 16 lines, 32.185.000 đ | same | ĐÚNG |
| Waiting: number in the menu for Duyệt sổ thu | 16 lines + 7 loose hóa đơn = 23 | 23 | ĐÚNG |
| Waiting: attendance | 165 rows, 38 answers | same | ĐÚNG |
| Zalo morning text, made for 10/12, 20/12 and 24/12, not sent | own counts and sums | same: people, names, month revenue, branches without a sổ thu | ĐÚNG |
| Same month on Tổng quan, Kinh doanh (Chrome) | 6.206.050.000 đ | same | ĐÚNG |
| Same day on Tổng quan, Kinh doanh (Chrome) | 243.920.000 đ | Kinh doanh the full number, Tổng quan "243,9 tr" | ĐÚNG |
| Chấm công 20/12 (Chrome) | 146/152 present, 10 late, 6 absent | same | ĐÚNG |
| Excel, really downloaded: CN01, CN08, CN22 | 22 days of revenue and visits, and the total = the page | same. The other 19 branches: not downloaded, same code | ĐÚNG |
| Closed branch, and a day the whole company is closed (laid over) | nobody absent, not in the totals | 2.264 comparisons, 0 different | ĐÚNG |
| Branch that did not send (laid over): lists and totals | not counted as absent | not counted | ĐÚNG |
| Branch that did not send: page of one person | not "Vắng" | was "Vắng"; now "Chưa có dữ liệu" | **SAI 3, đã sửa** |
| Lines not approved are not revenue | 0 đ added | 0 đ added, shown as waiting | ĐÚNG |
| Page with every line removed (laid over) | "chưa có sổ thu" | was a day of 0 đ; now "chưa có sổ thu" | **SAI 1, đã sửa** |
| Page whose lines all wait (laid over) | same words on every page | was different; now the same sentence on all three | **SAI 2, đã sửa** |

### 4 phần mới

| Mục kiểm tra | Kết quả mong đợi | Kết quả thật | |
|---|---|---|---|
| Move from a future day: attendance before that day | the same as without the move | 2.611 comparisons, 0 different | ĐÚNG |
| Move: attendance from that day on | new branch | new branch (2.785 comparisons) | ĐÚNG |
| Move: 24/12, 24/12 23:58, 25/12 00:01 on Danh mục, branch counts, Tìm kiếm, page of a person, incoming files | old branch until midnight, then the new one | as expected | ĐÚNG |
| Move: without it again | as before | as before (reading only) | ĐÚNG |
| Rule that has not begun: earlier days | do not change | 2.611 comparisons, 0 different | ĐÚNG |
| Link to the repeated page (Chrome, second page laid over) | opens the page sent before | opens page 485, the right one | ĐÚNG |
| **Saving** a move, its Huỷ, removing a rule, removing and reopening a hóa đơn | see script, parts 3, 4, 8 | as expected, run by the user on the copy | ĐÚNG |

### Lưu dữ liệu

| Mục kiểm tra | Kết quả mong đợi | Kết quả thật | |
|---|---|---|---|
| `rehearse.mjs`, `try-saves.mjs` read `GET /errors/counts` | `.rows` | read `.attendance`, which no longer exists. **Fixed 24/12** (3 places). Not run again: both write | CHƯA KIỂM TRA ĐƯỢC |
| New `scripts/try-saves-2.mjs` refuses a DB that is not on this computer | refuses | refused both tries (other host; `?host=`) | ĐÚNG |
| .xlsx, lịch nghỉ, khách hàng, gõ tay sổ thu, page twice, real kế toán login | see script | as expected, run by the user on the copy: 56 right, and SAI 1 | ĐÚNG |

### Phân quyền

| Mục kiểm tra | Kết quả mong đợi | Kết quả thật | |
|---|---|---|---|
| All 106 routes over HTTP, as owner / kế toán / nobody / made-up cookie | as in HANDOFF | as in HANDOFF, table in part 4 | ĐÚNG |
| `DEMO_LOGIN` not set | no way in | running API: `POST /auth/demo` → 404; every page route without a login → 401 | ĐÚNG |

Tests before the fixes: API 423 passed, 2 skipped. Web 136 passed. Seed 15 passed. Lint and web build clean.

## 2. Ba lỗi SAI, đã sửa 24/12

The user asked for all three fixes on 24/12. One test each; the tests of errors 1 and 3 were seen to fail with the old code.

**SAI 1. A page with every line removed counted as a day of 0 đ.** The sums of money were right, the percentages were wrong.
- **Was:** one such page for CN01 on 22/12 turned Kinh doanh from ▲ 0,7% to ▼ 3,3%; CN01 "3 ngày" was compared with 28.330.000 đ instead of 18.500.000 đ.
- **Now:** such a page counts as "chưa có sổ thu". With the same page laid over: ▲ 0,7% and 18.500.000 đ, the same as without the page.
- **Code:** `hasBook` in `apps/api/src/sales/sales.sql.ts`, used for the day list, the comparison and the branch page (`branch.sql.ts`). Test: `sales.spec.ts`.
- **Kept on purpose:** a page that **never had a line** still counts as 0 đ. An older test says why: nobody came that day. The first version of this report said there was no such note; that was wrong. It also means a page typed by hand with a day and no line yet counts as 0 đ.

**SAI 2. A branch whose lines all wait was not named; Tổng quan and Kinh doanh said that all sổ thu were there.**
- **Now:** the same two sentences on Tổng quan, Kinh doanh and Zalo, for example "1 chi nhánh chưa có sổ thu ngày 22/12: 394 Nguyễn Chí Thanh" and "1 chi nhánh chờ duyệt sổ thu ngày 22/12: 187 Nguyễn Chí Thanh". Branches by address, at most 5 names, then "và N chi nhánh khác". "Đã đủ sổ thu" only when both lists are empty.
- **Also:** Trợ lý AI gets the two lists apart. Lines whose amount could not be read count as waiting too (before, such a day looked like 0 đ).
- **Code:** one rule, `onlyWaits` (API `sales.sql.ts`, web `sales.ts`); one wording, `bookGaps` (API `assistant/words.ts`, web `sales/view.ts`). Tests: `view.test.ts` and `morning.spec.ts` expect the same sentences word for word.

**SAI 3. The page of one person said "Vắng" when the branch did not send its file.**
- **Now:** "Chưa có dữ liệu", not counted in Vắng nor in the working days: "13 ngày làm, 1 ngày chưa có dữ liệu". A punch made at another branch still counts.
- **Code:** `staffDaysSql` in `apps/api/src/dashboard/dashboard.service.ts`, `StaffHistoryDrawer.tsx`. Test: `dashboard.service.spec.ts`.

**Calculated again after the fixes, the same way as part 1:** month **6.206.050.000 đ**, 22/12 243.920.000 đ, 430 lượt, 16 lines / 32.185.000 đ waiting: nothing changed. 44 + 374 + 115 + 651 revenue comparisons and all attendance comparisons: 0 different. Zalo text for 3 days, Chrome screens and 3 Excel files: right. The table of roles (part 4) was not run again: no route changed.
Tests: API 426 passed, 2 skipped. Web 137. Seed 15. Lint and web build clean.

## 3. Việc của bạn: thử lưu thật

The script works on a **copy** of the local DB, `hoanggia_thu`, with its own API on port 3199 and no keys. Your local DB is only read (counted before and after), your running API can stay on, and nothing is paid for.
**First run by the user, 24/12: 56 ĐÚNG, 0 SAI mới, 1 SAI đã biết.** The one was SAI 1. **Second run, after the fixes: 57 ĐÚNG, 0 SAI.** The script no longer has a "đã biết" list: any SAI is new. Claude does not run the saves.

```bash
# To run it again: the backup of 24/12 is there, so start with this line and then go to step 2
docker exec hoanggia-db dropdb -U hoanggia hoanggia_thu

# 1. Backup, outside the repo (reads the DB, writes one file)
mkdir -p ~/hoanggia-backup && chmod 700 ~/hoanggia-backup
docker exec hoanggia-db pg_dump -U hoanggia -Fc hoanggia > ~/hoanggia-backup/hoanggia-2026-12-24.dump
ls -lh ~/hoanggia-backup    # about 700 KB; 0 bytes = stop here

# 2. The copy (makes a new DB, does not touch hoanggia)
docker exec hoanggia-db createdb -U hoanggia hoanggia_thu
docker exec -i hoanggia-db pg_restore -U hoanggia -d hoanggia_thu < ~/hoanggia-backup/hoanggia-2026-12-24.dump

# 3. Look first, then save into the copy
node scripts/try-saves-2.mjs
node scripts/try-saves-2.mjs --save

# 4. Afterwards: throw the copy away (also before a second run)
docker exec hoanggia-db dropdb -U hoanggia hoanggia_thu
```

**Expected at the end:** `57 ĐÚNG, 0 SAI`. Paste everything it prints. If it says that the API is not built: `pnpm --filter api build`.

**Only if the local DB is ever damaged** (this replaces all of it with the backup; stop the API first):
```bash
docker exec -i hoanggia-db pg_restore -U hoanggia -d hoanggia --clean --if-exists --single-transaction < ~/hoanggia-backup/hoanggia-2026-12-24.dump
```
The backup holds real customers: do not send it to anyone, delete it when it is not needed any more.

## 4. Phân quyền: mọi API

Each route was called over HTTP through the real guard; the work behind it was replaced, so nothing ran. "chặn" = 403 for the kế toán, 401 without a login or with a made-up cookie.

| API | Chủ công ty | Kế toán | Chưa đăng nhập |
|---|---|---|---|
| POST `/assistant/ask` | được | chặn 403 | chặn 401 |
| GET `/assistant` | được | chặn 403 | chặn 401 |
| POST `/auth/demo` (404 without `DEMO_LOGIN`) | được | được | được |
| POST `/auth/login` | được | được | được |
| POST `/auth/logout` | được | được | được |
| GET `/auth/me` | được | được | chặn 401 |
| POST `/auth/password` | được | được | chặn 401 |
| GET `/branches` | được | được | chặn 401 |
| DELETE `/catalog/aliases/:id` | được | được | chặn 401 |
| POST `/catalog/aliases` | được | được | chặn 401 |
| DELETE, PUT `/catalog/branches/:id` | được | được | chặn 401 |
| GET, POST `/catalog/branches` | được | được | chặn 401 |
| DELETE `/catalog/staff/:id/move` | được | được | chặn 401 |
| DELETE, PUT `/catalog/staff/:id` | được | được | chặn 401 |
| GET, POST `/catalog/staff` | được | được | chặn 401 |
| DELETE, PUT `/closures/:id` | được | được | chặn 401 |
| GET, POST `/closures` | được | được | chặn 401 |
| POST `/customers/:id/bikes` | được | được | chặn 401 |
| DELETE, GET, PUT `/customers/:id` | được | được | chặn 401 |
| GET, POST `/customers` | được | được | chặn 401 |
| GET `/dashboard/branches` | được | được | chặn 401 |
| GET `/dashboard/days` | được | được | chặn 401 |
| GET `/dashboard/meta` | được | được | chặn 401 |
| GET `/dashboard/people` | được | được | chặn 401 |
| GET `/dashboard/top-late` | được | được | chặn 401 |
| POST `/errors/:id/fix` | được | được | chặn 401 |
| PATCH `/errors/:id` | được | được | chặn 401 |
| GET `/errors/counts` | được | được | chặn 401 |
| POST `/errors/ignore` | được | được | chặn 401 |
| GET `/errors/questions` | được | được | chặn 401 |
| DELETE `/errors/words/:word` | được | được | chặn 401 |
| POST `/errors/words` | được | được | chặn 401 |
| GET `/errors` | được | được | chặn 401 |
| GET `/` (hello page) | được | được | được |
| POST `/ingest/attendance` (needs `X-API-Key`) | được | được | được |
| POST `/ledger/bills/:id/remove` | được | được | chặn 401 |
| POST `/ledger/bills/:id/reopen` | được | được | chặn 401 |
| PUT `/ledger/bills/:id` | được | được | chặn 401 |
| GET `/ledger/count` | được | được | chặn 401 |
| GET `/ledger/health` | được | được | chặn 401 |
| POST `/ledger/lines/:id/confirm` | được | được | chặn 401 |
| POST `/ledger/lines/:id/remove` | được | được | chặn 401 |
| POST `/ledger/lines/:id/reopen` | được | được | chặn 401 |
| POST `/ledger/lines/confirm` | được | được | chặn 401 |
| POST `/ledger/lines/remove` | được | được | chặn 401 |
| PUT `/ledger/pages/:id/date` | được | được | chặn 401 |
| POST `/ledger/pages/:id/lines` | được | được | chặn 401 |
| POST `/ledger/pages/:id/untype` | được | được | chặn 401 |
| GET `/ledger/pages/:id` | được | được | chặn 401 |
| GET `/ledger/pages` | được | được | chặn 401 |
| POST `/ledger/photos/:id/type` | được | được | chặn 401 |
| GET `/ledger/photos/:id` | được | được | chặn 401 |
| POST `/ledger/uploads/read` | được | được | chặn 401 |
| GET, POST `/ledger/uploads` | được | được | chặn 401 |
| GET `/log/actions` | được | chặn 403 | chặn 401 |
| POST `/log/browser` | được | được | chặn 401 |
| GET `/log/problems/:code` | được | chặn 403 | chặn 401 |
| GET `/log/problems` | được | chặn 403 | chặn 401 |
| GET `/log/status` | được | chặn 403 | chặn 401 |
| PUT `/photos/:id/kind` | được | được | chặn 401 |
| PUT `/photos/folders/:branchId` | được | chặn 403 | chặn 401 |
| GET `/photos/folders` | được | chặn 403 | chặn 401 |
| POST `/photos/scan` | được | được | chặn 401 |
| DELETE `/reports/receivers/:id` | được | chặn 403 | chặn 401 |
| POST `/reports/receivers/code` | được | chặn 403 | chặn 401 |
| GET, PUT `/reports/settings` | được | chặn 403 | chặn 401 |
| POST `/reports/test` | được | chặn 403 | chặn 401 |
| DELETE `/rules/:id` | được | chặn 403 | chặn 401 |
| POST `/rules/preview` | được | chặn 403 | chặn 401 |
| GET, POST `/rules` | được | chặn 403 | chặn 401 |
| GET `/sales/branch/:code/bills` | được | được | chặn 401 |
| GET `/sales/branch/:code/months` | được | được | chặn 401 |
| GET `/sales/branch/:code` | được | được | chặn 401 |
| GET `/sales/compare` | được | được | chặn 401 |
| GET `/sales/days` | được | được | chặn 401 |
| GET `/search` | được | được | chặn 401 |
| GET `/sources/attendance/days` | được | được | chặn 401 |
| DELETE `/sources/keys/:id` | được | chặn 403 | chặn 401 |
| GET, POST `/sources/keys` | được | chặn 403 | chặn 401 |
| GET `/staff/:id/days` | được | được | chặn 401 |
| GET `/summary/range` | được | chặn 403 | chặn 401 |
| POST `/summary/rebuild` | được | chặn 403 | chặn 401 |
| GET `/uploads/:id/rows` | được | được | chặn 401 |
| GET `/uploads/:id` | được | được | chặn 401 |
| POST `/uploads/preview` | được | được | chặn 401 |
| GET, POST `/uploads` | được | được | chặn 401 |
| POST `/users/:id/lock` | được | chặn 403 | chặn 401 |
| POST `/users/:id/password` | được | chặn 403 | chặn 401 |
| PUT `/users/:id` | được | chặn 403 | chặn 401 |
| GET, POST `/users` | được | chặn 403 | chặn 401 |
| POST `/zalo/webhook` (needs the Zalo secret) | được | được | được |

**Tests there are** (`apps/api/src/auth/auth.spec.ts`): the exact lists of public and kế toán routes, 401 and 403 on a sample of paths, `DEMO_LOGIN` closed and open.
**Tests to add:**
1. Call **every** route over HTTP as kế toán, without a login and with a made-up cookie (today only a sample). It then also covers new routes.
2. `POST /ingest/attendance` with a missing, wrong and switched-off key → 401. Today only `scripts/try-saves.mjs` tries this. (`/zalo/webhook` with a wrong secret has a test: `reports.spec.ts:190`.)
3. SAI 1–3: one test each. **Done 24/12.**

## 5. Bạn phải tự thử (costs money or needs a real account)

Do these on this machine, not on the online link.

**A. Reading a photo with OpenAI** (HANDOFF: a few cents)
1. Use a hand-written test page from `docs/demo-papers.md`, not a real customer page. Write down its day, number of lines and total.
2. Duyệt sổ thu → **Tải ảnh lên** → pick the branch → choose the photo.
3. Wait until the list says it is a sổ thu page, then open it.
- **Right:** the branch is the one you picked; day, number of lines and total are the same as on paper; unclear lines are marked. Kinh doanh does not change before you approve, then goes up by exactly the approved amount.
- **Upload the same file again:** no second page.
- **Wrong:** money in Kinh doanh before you approve, or a wrong amount that is not marked.
- Afterwards: this page stays in the local DB. Use the restore command above to take it out.

**B. Zalo**
1. Put `ZALO_BOT_TOKEN` in `apps/api/.env` (`docs/setup.md`) and restart the API.
2. Log in as owner → Thông báo → add a receiver → send the 6-digit code to the bot from your phone.
3. Press **Gửi thử**.
- **Right:** one message arrives, with the same numbers as the pages. With today's local data: "Chưa có chấm công hôm nay.", "KINH DOANH 01–22/12", "Thu 6,21 tỷ", "2 chi nhánh chưa có sổ thu ngày 22/12: 394 Nguyễn Chí Thanh, 187 Nguyễn Chí Thanh".
- **Then:** switch the daily message on with an hour a few minutes ahead. Right = exactly one message at that hour.
- **Wrong:** nothing arrives, it arrives twice, or a number is different.

**C. Trợ lý AI** (HANDOFF: about $0.0076 a question; totals of this DB go to OpenAI)
1. Log in as owner → Trợ lý AI. Ask: "Doanh thu tháng này bao nhiêu?" → **6,21 tỷ**, up to 22/12.
2. "Ngày 20/12 có bao nhiêu người vắng?" → **6** (10 late, 146 of 152 present).
3. "Chi nhánh nào chưa có sổ thu ngày mới nhất?" → **CN01, CN02** (22/12).
4. "Lợi nhuận tháng này bao nhiêu?" → it says it does not know. **Wrong:** any number.
5. Log in as kế toán → Trợ lý AI is not in the menu.
- For a wrong answer, give Claude the question and the answer: the app does not keep the text.

## 6. Push to the online link?

**Yes, as far as this check goes:** the second run of the save script gave 57 ĐÚNG, 0 SAI. The user decides when.
- **The four new parts are already on `origin/master`** (`120e575`), and every push to `master` updates the client's link by itself. So they, and SAI 1–3 in the old form, are most likely online now. The link itself was not opened in this check.
- **The fixes need no migration** and change no saved data.
- Until the push, on the online link: before **Bỏ cả trang** on a page with a wrong day, correct the day first if the page is a real one.
