# Two roles only: Chủ công ty and Kế toán

Status: **all 7 steps built 24/12, not committed. Tests, lint, build and Chrome with faked answers pass. Migration `20261231000000_accountant_role` run on this machine by the user. The user checked `ketoan` against the real API (22 branches, 403 on the owner parts) and still has to look at the screens.** Replaces the role "Trưởng cửa hàng" of `2026-12-22-users-login.md`.

## Goal (user, 24/12)

| Page | Chủ công ty | Kế toán |
|---|---|---|
| Tổng quan, Chấm công, Kinh doanh (with Xuất Excel), Khách hàng | yes | yes, all 22 branches |
| Nhập chấm công, Duyệt sổ thu | yes | yes, all 22 branches; **the one who approves sổ thu** |
| Chi nhánh, nhân sự · Lịch nghỉ chi nhánh | yes | yes, see and change |
| Người dùng, Kết nối phần mềm, Nhật ký hệ thống, Quy tắc chấm công, Chỉ tiêu KPI, Thông báo, Trợ lý AI | yes | **no** |

A Kế toán has no store. Trưởng cửa hàng is gone.

## 1. Rights in the API

Kept as it is: every route is **owner only** unless it is marked, and `auth.spec.ts` lists every open route, so a new route can not open by mistake.
`@AlsoManager()` becomes `@AlsoAccountant()`; the guard (`auth/auth.guard.ts:43`) lets `accountant` in only there. `@OwnerOnly()` has no use left and goes.

**Already open, stays open:** `/auth/me`, `/auth/password`, `/log/browser`, `/dashboard/*`, `/branches`, `/search`, `/staff/:id/days`, `/uploads*`, `/errors*`, `/ledger/*`, `/sources/attendance/days`, reading `/catalog` and `/closures`, `POST /catalog/staff`, `POST /catalog/aliases`.

**Opens now (23 routes):**

| Routes | For |
|---|---|
| all 5 of `/sales` | Tổng quan, Kinh doanh, Xuất Excel (the browser makes the file from `/bills?all=1`) |
| all 6 of `/customers` | Khách hàng |
| 6 of `/catalog`: add / rename / delete a branch, change / delete a person, delete another code | Chi nhánh, nhân sự |
| 3 of `/closures`: add, change, delete | Lịch nghỉ |
| `DELETE /errors/words/:word` | "Quên chữ này" on Nhập chấm công |
| `PUT /photos/:id/kind`, `POST /photos/scan` | buttons that are **on** Duyệt sổ thu, see part 3 (question 2) |

**Stays closed, answers 403:** `/users*`, `/rules*`, `/reports*`, `/assistant*`, `/log/*` (except `browser`), `/sources/keys*`, `/photos/folders*`, `/summary/*`.
KPI has no API: it lives in the browser, so only the page is closed (see part 3).

## 2. Every place limited to one store

A Kế toán works for all branches, so the limit has no user left. **Proposal: take it out**, not leave it always empty: a dead limit looks like protection and is not.

| Where | Today |
|---|---|
| `auth/auth.guard.ts` | `Store`, `storeOf()`, 403 for an account without a store |
| 7 controllers: catalog, closures, dashboard, errors, ingest, `photos/review` + `photos/upload`, sources | hand `@Store()` on |
| `dashboard.service`, `sources.service`, `closures.service`, `catalog.service` | filter by store (raw SQL in the first two) |
| `errors.service` | `within()`, "chỉ sửa được … cửa hàng mình", a known word can not be changed, rows of another store set aside in `retry()` |
| `ingest.service` + `parse.ts` | `keepStore()`, own fingerprint per store, "File này chỉ có lượt chấm của cửa hàng khác" |
| `photos/review.service`, `upload.service`, `photos.service` + `scans.ts` | filter by store; upload takes the store from the account → now `branchId` is always required |
| Web: `UploadPhotos`, `LedgerPage`, `PhotoTrouble`, `WaitingRows`, `DoneRows` | `owner` checks hide the branch column, the branch picker and some buttons → all shown to both |
| Web: `AccountMenu`, `DashboardPage:313` | show the store of the account → gone |

Kept: the column `upload_file.branch_id` and the reason `other_branch`, because old rows may have them (on this machine: 0 files). Nothing writes them any more.

**What we lose:** a store's own file could not add punches for another store. Now a file is checked like the owner's today. The known trap "code 12 is two people in two stores" (HANDOFF) stays open until the first real file.

## 3. Buttons and warnings that lead to a closed page

Checked: every `go(…)` link and every text that names a page.

| On | Leads to | For a Kế toán |
|---|---|---|
| Tổng quan (`OverviewPage:89`) and Kinh doanh (`SalesPage:78`), empty: "Kết nối thư mục ảnh" | Kết nối phần mềm | no link; text "Hãy nhờ chủ công ty kết nối thư mục ảnh." |
| Kinh doanh, one branch (`BranchSalesPage:157`): "Sửa" next to the KPI | Chỉ tiêu KPI | hidden; the number stays |
| Warning "Ảnh sổ thu chưa tự về", button **Quét lại** | a call of Kết nối phần mềm | works (question 2) |
| Duyệt sổ thu: "Đây là sổ thu / hóa đơn", "Là sổ thu", "Bỏ ảnh"; "Hãy nhờ chủ công ty chọn giúp" | the same | works; the sentence goes. The approver must be able to answer it |
| Chấm công, "Lịch nghỉ ›"; Nhập chấm công, "Chi nhánh mới" | open now | works |
| Tìm kiếm | lists pages | already lists only pages the person may open |
| A typed or old link (`#/rules`) | closed | opens Tổng quan, as today with the first page |

**KPI, needs a decision (question 4).** Targets are saved in **one browser** (`kpiTargets.ts`). The Kế toán's browser shows the made-up start numbers, not what the owner typed, and they can not open the page to see that. So "đạt x% KPI", "Chậm KPI" and "Chép lời nhắn cho chi nhánh" can differ between the two people.

**Menu:** same menu for both, without the closed items: Xem (4), Làm mỗi ngày (2), Thiết lập (2: Chi nhánh, nhân sự; Lịch nghỉ). Starts on Tổng quan. One list `ACCOUNTANT_PAGES` in `auth.ts` drives menu, search and links; `forManager` goes. Trợ lý AI does not show.

## 4. Accounts that exist, and the migration

Local DB, read 24/12: `admin` (owner) and `cn01` (manager, CN01, not logged in). Nothing is online yet (HANDOFF). So only the demo account is touched here.

**A migration is needed:** the DB only knows `owner` and `manager`. `20261231000000_accountant_role`, **the user runs it**:

```sql
-- Old store managers saw one store. They must not wake up with the revenue of all 22: locked and logged out.
DELETE FROM "core"."session" WHERE "user_id" IN (SELECT "id" FROM "core"."app_user" WHERE "role" = 'manager');
UPDATE "core"."app_user" SET "locked_at" = COALESCE("locked_at", now()) WHERE "role" = 'manager';
ALTER TYPE "core"."UserRole" RENAME VALUE 'manager' TO 'accountant';
```

- They stay in Người dùng as "Kế toán · Đã khoá", so files and approvals still say who did them. **"Mở khoá" gives that person all 22 branches**; the page asks first and says so.
- `app_user.branch_id` stays in the DB, unused: nothing is deleted, going back is easy.
- Order: stop the API → `pnpm --filter api db:migrate` → `pnpm --filter api build` → start. Old code with the new DB, or the other way round, gives errors on Người dùng and for these accounts.
- Back: rename the value back to `manager`, run the old code, unlock by hand. New Kế toán accounts are then refused by the old code (no store), not let in.
- Run by the user on this machine 24/12, no error.

**New account on this machine without a reset:** Người dùng → Thêm người → Kế toán, or `pnpm --filter api user:create --login ketoan --name "Kế toán" --role accountant --password demo1234`.
`--branch` is taken out of `user:create`, so an old command stops with an error and does not make an owner.

## 5. 22 branches at once: is it still easy?

**Nhập chấm công: not if every branch has its own file.** The plan so far was "one file per store, put in by that store" (question 12 for the client, no answer yet). Now one person would do it 22 times, 3 clicks each.

| Found | Fix in this plan |
|---|---|
| One file at a time | **Not now** (user, 24/12): first the client says whether the machine gives one file for all or one per store |
| "Ngày 23/12 còn thiếu 5 chi nhánh" does not say which | Name them: "CN04, CN09, …" (`/sources/attendance/days` also returns the codes) |
| "Các file đã nhập" shows 5 a page | 25 a page |
| Tổng quan and Chấm công add up waiting rows from the newest **200 files** (`ingest.service.ts:250`), about 9 days at 22 files a day: the number becomes too low | Count in the DB (`openCounts()` is there, unused) |

"Cần bạn trả lời" is fine: one answer per code settles all rows, and it says at which branch when the file has that column.

**Duyệt sổ thu: works, with one real hole.**

| Found | Fix in this plan |
|---|---|
| The list holds the newest **300 pages** (`review.service.ts:112`), about 2 weeks at 22 a day. An older page that still waits is counted in the menu but **can not be found** | Every waiting page is always in the list, plus the newest 300 done ones. Same limit for hóa đơn without a line: say "300 trong N" |
| After a page: back, look for the next, click, 22 times | Button **"Trang chờ duyệt tiếp theo ›"** when nothing waits on the page |
| Only the code "CN07", the address on hover | Code and address, as in Tải ảnh lên |
| No way to look at one branch | One pick list "Tất cả chi nhánh" |

Good already: waiting pages come first, "Duyệt N dòng đọc rõ" is one click a page, and Tổng quan names branches without a sổ thu. **No** "approve all branches at once": a person must see the day of each page.

## 6. Every "trưởng cửa hàng"

- **App:** `auth.ts` label, `LoginGate` demo button, `UsersPage` (sentence, role choice, the store field goes), `log/actions.ts` label, messages in `users.service`, `catalog.service`, `errors.service`, `ingest.service`; comments in the controllers, `schema.prisma`, `Sidebar`, `uploads.ts`. Old lines in Nhật ký hệ thống keep the old word: it is history.
- **Demo account:** `cn01` → **`ketoan`** / `demo1234`, "Kế toán". In `demo-reset.sh`, `cloud-reset.sh`, `create-user.ts`, `LoginGate.tsx`. The fake data (`packages/seed`) has no such word, nothing to change.
- **`rehearse.mjs` part 4:** new checks: `ketoan` sees 22 branches and `/sales/days`, gets 403 on `/users` and `/rules`. The known bug in the same file (reads `attendance` from `/errors/counts`) stays a separate point of HANDOFF; the rehearsal still fails until that is done.
- **HANDOFF:** module table, "Decisions already made" (who approves Draft money; who sets closures: now decided), data trap "sees only files they sent", "Việc tiếp theo".
- **demo-script:** lines 22, 24 (what to show: `ketoan`, 22 branches, no Người dùng), 56.
- **he-thong.html:** the flow box "trưởng cửa hàng hoặc chủ công ty", the lead sentence, the table "Ai mở được" (Thiết lập split in two rows), the row "Đăng nhập, phân quyền", the date at the top.
- **Also:** `setup.md:46`, `deploy.md:67`, `meeting-questions.md` 9, 12, 35 (ask about the Kế toán instead). Old plans stay as history; `2026-12-22-users-login.md` gets one line pointing here.

## Steps (small, tests after each)

1. API: role, guard, 23 routes, `users.service`, `create-user`, migration file, `auth.spec.ts`. **Stop: the user runs the migration.**
2. API: take the store limit out, one service at a time, with its tests.
3. Web: role, pages, menu, Người dùng, login button, the links of part 3.
4. Duyệt sổ thu for 22 branches (part 5).
5. Nhập chấm công for 22 branches (part 5).
6. Scripts and documents (part 6). The two reset scripts were done in step 1: with `--branch` gone they would have stopped halfway, after emptying the tables.
7. `pnpm -r test`, `pnpm -r lint`, web build; Chrome with faked answers, both roles, computer and phone; self-review.

**Tests that matter:** the exact list of open routes; a Kế toán gets 403 on each closed group and all branches on the open ones; can not make or change an account; a waiting page older than 300 others is in the list; missing branches are named.

## Not in this plan

Many attendance files at once · KPI targets in the DB · dropping the unused columns · more than two roles · reading a branch from a file name.

## Questions for the user: answered 24/12

**1 yes · 2 yes · 3 not now, only the three small fixes · 4 leave KPI as it is; the targets must be in the DB before real numbers are used.** As they were asked:

1. **Old trưởng cửa hàng accounts: lock them?** Proposed: yes. The other way (they become Kế toán by themselves) shows them all revenue.
2. **May a Kế toán press "Quét lại" and say "this photo is a sổ thu / hóa đơn"?** Proposed: yes, both are on Duyệt sổ thu. Both start reading at OpenAI, inside the monthly limit. Kết nối phần mềm itself stays closed.
3. **Many files at once on Nhập chấm công: build now?** Proposed: yes, unless you know the client's machine gives one file for the whole company; then step 5 is only the small fixes.
4. **KPI differs per browser: leave it for now?** Proposed: yes, while the numbers are samples; a separate plan puts the targets in the DB before real use. The other way: hide KPI from the Kế toán until then.
