# Dòng lỗi by source

Status: **approved and done 2026-12-20** ("ok làm theo đề xuất đi").

Why: each source (attendance, KiotViet sales, branch reports) will have its own columns and its own fix form, so one
mixed error table will not work. Same layout as Tải dữ liệu.

## Changes (no DB change: error → file → `upload_file.kind`)

1. API: `GET /errors?kind=attendance` (unknown kind → 400, same check as `/uploads`); `GET /errors/counts` →
   open rows per kind, e.g. `{ "attendance": 177 }`. Read-only.
2. Web: source tabs at the top of Dòng lỗi — **Chấm công (n)**, Bán hàng (KiotViet) and Báo cáo chi nhánh greyed
   "Sắp có". Status filter, file filter (only this source's files) and the table stay below. `#/errors?file=ID` still
   preselects the file.

## Checks

Unit test (fake Prisma) that the kind reaches the query; read-only DB test that counts match; web tests, lint,
build; browser check (no clicks that write). Demo numbers do not change.

## Done (2026-12-20)

As planned. API 88 passed / 2 skipped (+1 unit, +1 read-only DB test), web 19, lint clean. Browser (GET only):
tabs "Chấm công (177)" + 2 greyed, `#/errors?file=1` preselects file #1. The tab count refreshes after each ignore.
