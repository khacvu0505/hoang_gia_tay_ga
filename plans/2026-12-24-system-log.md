# Nhật ký hệ thống: what a developer needs to find a problem

Status: **built 24/12 (approved by the user, on the same branch as the photo work), not committed. Migration `20261230000000_system_log` run on this machine by the user.** Tests, lint, build and Chrome with faked answers pass; nothing has been written to a real log table yet.

## Goal

A developer opens one page and answers within a minute: is the system well, what broke, for whom and why, what was changed just before.

## Found (24/12)

- An unexpected error reaches the user as "Internal server error", without a number or a time to tell the developer.
- A page that crashes in the browser goes white (no error boundary), and nobody but that user knows.
- Technical reasons are only in the text output of the server.
- Changes to rules, staff, branches, closures, accounts, folders and settings do not keep who made them. `review_log` (sổ thu) does, but no page shows it.

## The page: `#/log`, link under Kết nối phần mềm → Dành cho kỹ thuật viên. Owner only.

1. **Top: is it well now?** One row each: Database · Quét ảnh · Đọc ảnh (OpenAI) · Zalo · version running since. ✓ or ✕ with the reason.
2. **Lỗi** (opens first). The same error is one row with a count, first and last time, and how many people: not 200 rows for one bug. New ones on top.
3. **Thao tác.** One plain sentence each: "admin sửa quy tắc chấm công: trễ sau 07:30 → 07:45".
4. A click opens the detail: code, time, person, page, request, status, duration, stack, and the **changes made in the 30 minutes before**. Button **"Chép cho dev"** copies all of it as text.
5. Filters: code, person, day. Nothing more.

## The error code

Every unexpected error gets a short code (`HG-7K2F`), made from the error itself: the same bug always has the same code, also after a restart. A fix that changes the message or the function gives a new one. The user sees "Có lỗi, hãy gửi mã HG-7K2F cho kỹ thuật"; the developer types it on the page. The same code is in the server's text log, for when the page itself cannot open.

## What is kept, and what is not

- Kept: unexpected errors (5xx), browser crashes, timer failures, failed logins, slow calls (over 3 s), and every action that changes data.
- Not kept: page views and normal reads (noise), and expected refusals such as "chưa có số tiền".
- **Never:** passwords, keys, cookies, request bodies, search text. Phones and plates are masked (`090****001`), also inside error texts.
- Old and new values only for rules, staff, branches, closures, accounts, folders and message settings, from a list of allowed fields (`actions.ts`). For sổ thu: branch and day only; the values are in `core.review_log`.
- Normal logins are not written any more (user, 26/12); failed ones are.
- A failed login keeps the typed name only when it is a real account: people type passwords in the wrong box.
- At most 60 problems a minute; a clock that keeps failing is one row in 10 minutes.
- 90 days, then deleted by the daily timer.

## How

- One table `ops.log` (one migration, only adds): kind, code, at, user id and login, page, route, path, status, ms, text, detail (json). No fingerprint: the code is one.
- One global filter (errors) and one global interceptor (actions), so a new route is covered by itself. A test lists all changing routes and fails when one has no sentence.
- Writing the log never makes a request fail or wait: a failure goes to the text log.
- Browser: error boundary with the code and "Tải lại trang"; `POST /log/browser`, logged-in users only, limited in size and number.

## Not covered

- A crash in the live web gives the shortened names of the built code; the page and the message are right. Readable names need source maps, which would publish our code.
- A click that fails without crashing the page, unless the API answered with an error.
- Scripts run in the terminal (`user:create`, resets) and changes made directly in the database.
- Server or database completely down: Railway's log. Messages to the developer when something breaks (Zalo has no token yet): later, if wanted.

## Steps

1. Table, error filter, code, masking + tests. 2. Actions with sentences + old and new values + tests. 3. Browser crashes. 4. The page + Chrome check. 5. Docs; user runs the migration.
