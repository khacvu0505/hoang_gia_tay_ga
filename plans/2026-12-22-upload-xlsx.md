# Upload .xlsx as well as .csv (attendance)

Status: **built 2026-12-22, waiting for user review** (user: "ok làm luôn đi": build now, Vietnamese dates and Vào/Ra included).
Not tried yet: pressing "Tải lên" with an .xlsx on the real DB (only the user writes to the DB).

User (22/12): with no automatic feed, the client uploads by hand every day, likely from Windows; the upload must take
**CSV or XLSX**. Format table for all sources: design doc, "Định dạng file khi gửi tay".

## Today (checked)

- API reads CSV only: `parseCsv` in `apps/api/src/ingest/parse.ts:31`, called from `ingest.service.ts:72`.
- Time must be `YYYY-MM-DD HH:mm[:ss]` (`parse.ts:62`), type must be `in` / `out` (`parse.ts:117`).
- Web picks `.csv` only (`UploadPage.tsx:143`) and reads headers + preview with its own small parser (`csvPeek.ts`).
- Everything after parsing (checks, error rows, duplicates, summary) works on text records, so it does not change.
- The DB does not change: no migration.

## Library

`read-excel-file` (MIT), API only, exact version pinned (a release at least 7 days old; re-run the test below on it).

Tried in a scratch folder on 22/12 with 9.3.31 and made-up files:
- Date cells are exact to the second with the machine in Vietnam time (50.000 rows, 0 wrong, about 0,3 s).
- Clear errors for an old `.xls`, a cut file, and a non-Excel file.

Not chosen: `exceljs` (last release 2024, `npm audit` reports high issues in its dependencies).

## Changes

1. **API `parse.ts` + new `xlsx.ts`**: `parseUpload(bytes)` looks at the first bytes, not the file name:
   zip → xlsx, old Excel → "File .xls cũ: mở bằng Excel rồi lưu lại thành .xlsx", else → CSV as today.
   - First sheet only. Date cells become `YYYY-MM-DD HH:mm:ss` text, numbers become text, empty rows are skipped.
   - Header row = the first of the top 10 rows with 3 or more filled cells, so a company title above the table is fine.
   - Same limits: 10 MB, 50.000 rows. Same `{ headers, records }` result as CSV.
2. **API row checks**: also accept `DD/MM/YYYY H:mm[:ss]` (day first) and `Vào` / `Ra` (with accents, any case).
   `7h30` and `vao` stay errors: they are planted bad rows in the demo data, so the demo counts do not change.
3. **API `POST /uploads/preview`**: returns headers + first 5 rows, writes nothing. Same parser as the real upload,
   so the preview can never disagree with the result.
4. **Web**: accept `.csv` and `.xlsx`, use the preview call, show its errors, text "Excel (.xlsx) hoặc CSV, tối đa 10 MB".
   `guessMapping` stays; `peekCsv` is removed.
5. **Docs**: HANDOFF, demo script part 3 (only if this goes in the demo).

Order: 1 → tests → 2 → tests → 3 → 4 → checks. One small step at a time.

## Tests

- Small `.xlsx` fixtures: normal, title rows on top, date cells, dates as text, `.xls` bytes, broken file.
- The same rows as CSV and as XLSX give the same punches and the same errors.
- Seed file still gives exactly the planted errors (demo numbers 312 / 297 / 15 unchanged).
- `pnpm -r test`, `pnpm -r lint`, web build. Browser: pick a file and see the preview only; the user presses Tải lên.

## Limits

- A code shown as `0012` through number formatting is stored by Excel as `12`; it will show as "Mã NV lạ". Needs a real file.
- One row per day with "Giờ vào" / "Giờ ra", or date and time in two columns: not in this plan, waits for a real export.
- The same data sent once as CSV and once as XLSX: no double count, but every row lands in Lỗi dữ liệu as "Trùng".
- A small `.xlsx` can unpack to something very large. Fine locally; add an unpacked-size limit before hosting.
- Sales and branch-report uploads do not exist yet; they can reuse `parseUpload` later.

## Done (2026-12-22)

As planned, with `read-excel-file` 9.3.28. Also:
- **Error rows get the app's field names** (`ingest.service.ts`, `withFieldNames`). Before, a file with a "Mã NV" column
  showed "(trống)" for every value in Lỗi dữ liệu and in the fix form. The raw row stays as sent.
- A web page saved as `.xls`, and a password-locked file, get their own message.

Checks: API 131 passed / 2 skipped (was 114), web 59, lint and builds clean. Browser + curl on the local API, preview
only: Vietnamese .xlsx mapped by itself, demo CSV still 312 rows and 4 columns mapped, empty and too-big files show a
message; DB row counts the same before and after.

## Questions for the user (answered: now; yes)

1. **When?** The demo is 22–23/12 and uploads a CSV live. Suggested: build after the demo, so that step is not at risk.
2. **Change 2 (Vietnamese dates, Vào/Ra)**: include now? Suggested: yes, otherwise many Excel files would upload but fail row by row.
