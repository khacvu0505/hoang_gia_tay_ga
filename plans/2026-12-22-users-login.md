# Người dùng: log in, two roles

**24/12: the role trưởng cửa hàng is gone, replaced by Kế toán (all branches): `2026-12-24-two-roles-accountant.md`. The text below is history.**

Status: **built 2026-12-22 (approved by the user the same day). Unit-tested, seen in Chrome as both roles with faked answers.
Migrations run and login tried by the user the same day; store limits checked read-only on the real DB. Not committed yet.**

Differences from the text below:
- Rows of another store in a store's own file are counted in the **result** ("N dòng của cửa hàng khác nên không nhận"), not in the review step.
  They are kept as set-aside rows (`other_branch`). A file with nothing for the store is refused.
- A trưởng cửa hàng may also add a **new person at their own store** and answer what a new word means (Vào / Ra). They cannot change an
  answer that is already there, nor add branches. My choice, not asked: to confirm.
- The yellow line keeps its short words ("Chưa có dữ liệu ngày 21/12."): it already counts only their store.

User, 22/12: **trưởng cửa hàng puts in the file.** Nhân viên is only an idea for later; nothing for them to use yet.

Decided by the user, 22/12 (the client has not confirmed yet, `docs/meeting-questions.md` 12, 33, 35, 36):
- **Two roles**: chủ công ty, trưởng cửa hàng.
- **One common file format for all stores.** Read as: each store sends its own file, all with the same columns.
- **A trưởng cửa hàng may fix rows, but only of their own store.** No approval by the chủ.

Rule: simple first. The smallest version that lets the app go online safely.

## Who sees what

| | Chủ công ty | Trưởng cửa hàng |
|---|---|---|
| Opens on | Tổng quan | Nhập chấm công |
| Nhập chấm công, Cần xử lý | all | **own store only** |
| Chấm công | all stores | **own store only** |
| Everything else (Kinh doanh, KPI, Chi nhánh nhân sự, Quy tắc, Lịch nghỉ, Kết nối, Người dùng) | yes | not in the menu |

A trưởng cửa hàng has 3 menu items. Hidden items are not greyed: they are not there.
**Nhân viên: no account and no role in the form** until there is something for them (e.g. seeing their own hours). Adding a role later is small.

## Screens (2)

1. **Đăng nhập**: tên đăng nhập, mật khẩu, one button. Stays logged in for 30 days. "Quên mật khẩu? Hỏi chủ công ty."
2. **Người dùng** (chủ only): a list and one form: họ tên, tên đăng nhập, vai trò, cửa hàng (only for trưởng cửa hàng).
   Saving shows a first password once, to pass on. Buttons: Đặt lại mật khẩu, Khoá tài khoản. No e-mail, no self sign-up.
   Everyone can change their own password from the menu at the top right.

## One file per store, same format

What the code does today:
- Works already: "Đã nhận / Chưa nhận" is counted per branch per day (`summary/daily.sql.ts`, `source_status`), and many files per day are fine.
- Missing: `raw.upload_file` does not know who sent it or for which store, so "own files" and "own problem rows" cannot be filtered.
  → add `uploaded_by` and `branch_id` (both may be empty: old files, chủ, machine).

- **Must change:** the company "Vắng" number counts everyone at stores that have not sent yet (`dashboard.service.ts` `days()`: `sum(absent)` has no
  `source_status` filter; the people list and % too). With one file for all it hardly shows; with 22 files a day the owner sees a wall of
  "Vắng" every morning. → leave those stores out of Vắng and of the total, and say "N cửa hàng chưa gửi". Read from the code, not run.

Rules for a trưởng cửa hàng's file:
- No branch column → the staff's home branch, as today.
- Fixing: only rows from their own store's files; the store is fixed (not a choice) and the person comes from their own store's staff.
  The server checks this too. Rows of old all-store files stay with the chủ.
- Same format everywhere → the columns are recognised by themselves; the column question stays only as a safety net.
- Rows of **another store** are not saved. The review step says how many and why, before anything is saved. (To confirm: people who help at another store.)
- The yellow line on Nhập chấm công speaks about their store only: "Cửa hàng của bạn chưa có dữ liệu ngày 21/12."
- Unknown code: they choose from **their own store's staff**, inside Cần xử lý. That is part B of `2026-12-22-simple-flow.md`, so **part B comes first**.
- Chủ sees which stores have not sent yet; the branch table and the 14-day strip already show it.

## How

- Tables `core.app_user` (name, login, role, branch_id, password_hash, locked_at) and `core.session` (token_hash, user_id, expires_at).
  Passwords with Node's own scrypt, no new package. Migration only adds.
- One guard for the whole API: closed unless a route says who may use it. A test lists every route and fails when one has no role.
- For a trưởng cửa hàng the server takes the store from the account and ignores the one in the request. Applies to `/branches`, `/dashboard/*`,
  `/search`, `/staff/:id/days`, `/uploads*`, `/errors*`. Hiding menu items is not protection.
- `POST /ingest/attendance` keeps its own key. 5 wrong passwords → wait 15 minutes.
- Cookie (HttpOnly). Online, the web must pass `/api` through to the API on the same address, because browsers can block cookies from
  another site; `docs/deploy.md` changes for this.
- The first chủ account comes from a command the user runs. Locking or changing the last chủ is refused.

## Not in this version

Accounts for nhân viên, Zalo login, custom rights per person, a history of who changed what.

## Questions for the client

1. One **real exported file**: it sets the common format (question 11). Do all stores use the same machine or software (question 10)?
2. Do people sometimes work at another store (question 20)? Then their rows are in the other store's file, and that trưởng cửa hàng must be able to pick them.
3. Confirm: a trưởng cửa hàng sees and fixes only their own store, without the chủ checking (matters if the hours are used for pay, question 21).

## Steps

0. Part B of the simple flow. 1. Migration, passwords, sessions, first-account command. 2. Guard + route list test.
3. Vắng without the stores that have not sent; store limit on reading, import and problem rows + tests. 4. Đăng nhập, Người dùng, menu by role. 5. Browser check as each role; docs.
