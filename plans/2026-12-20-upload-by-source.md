# Tải dữ liệu by source + file detail (option A)

Status: **approved and done 2026-12-20** (migration applied by the user) ("ok làm theo đề xuất").

Why: the upload page mixes "upload a file" and "file history", and `raw.upload_file` cannot say what a file is for.
More sources are planned (KiotViet sales, branch reports).

## Changes

1. **DB (migration file only; the user runs it)**: `raw.upload_file.kind` — enum `UploadKind` (`attendance` for now),
   NOT NULL DEFAULT `'attendance'`, so old files become attendance. Run with `pnpm --filter api db:migrate`.
2. **API** (read-only additions):
   - `GET /uploads?kind=attendance` — list filtered by kind (unknown kind → 400).
   - `GET /uploads/:id` — file info + counts: rows, punches, errors open / fixed / ignored, first and last punch day
     (Asia/Ho_Chi_Minh), punches per branch.
   - `GET /uploads/:id/rows?offset&limit&only=` — stored raw rows (`raw.attendance_row.payload`) with each row's
     status: imported, error (open / fixed / ignored). `only=errors` filters.
   - New uploads save `kind: 'attendance'`.
3. **Web**:
   - Tải dữ liệu gets tabs: **Chấm công** (today's steps + its own file history), **Bán hàng (KiotViet)** and
     **Báo cáo chi nhánh** greyed "Sắp có".
   - Click a file → **file detail drawer**: summary, branches covered, raw rows table (paged, filter "chỉ dòng lỗi"),
     "Xem dòng lỗi" link. `#/upload?file=ID` opens it (links from elsewhere).
   - Chấm công page: small "File đã tải" link → the Chấm công tab of Tải dữ liệu.

## Limits

- The original file bytes are not stored, only the parsed rows; "download the original" is out of scope.

## Checks

API unit tests (fake Prisma) for the new service methods; a read-only DB spec after the migration; web tests, lint,
build; browser check (no uploads, no saves); demo script part 3 updated.

## Done (2026-12-20)

As planned. Checks: API 86 passed / 2 skipped (4 new read-only DB tests), web 19, seed 9, lint + build clean. Browser
(GET only): tabs (2 greyed), file #2 drawer 65 rows / 3 error rows, `#/upload?file=1` → 737 rows, "File đã tải" link.
