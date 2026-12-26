# Nhập chấm công: paste a Google Sheets link

Status: **approved and built 26/12, committed (`d5cb9fe`).** Read for real: a public sample sheet of Google (3.6 seconds) and one that is not shared. The client's own sheet, by the user: right total (12 people, 261,5 công, 15 OFF).

## Why

User, 26/12: "hỗ trợ thêm cả dán link". The client keeps the bảng công as an online sheet, so today somebody downloads it first and then uploads it.

## The smallest version

Under the file box on Nhập chấm công: **"Hoặc dán link Google Sheets"**, one text box, one button **Đọc**. After that everything is the same as with a file: preview, questions, Lưu bảng công.

- Takes a Google Sheets link, or a Drive link to an `.xlsx` / `.csv` file. Other addresses are refused in plain words.
- The link is read once, when the button is pressed. Nothing is remembered and nothing updates by itself: a changed sheet = paste again; the app then shows what changed before it replaces the month (exists).
- Not shared yet: the message names the email of the software to share with (Người xem), with a copy button.

## How

1. `photos/drive.ts`: `sheetFile(id)`: asks for name, type and size, then exports a Google Sheet as .xlsx, or downloads the .xlsx / .csv. At most 10 MB. View only, the same key as the photos.
2. `POST /uploads/from-link` `{ link }` (Owner and Kế toán) gives back the file. Saves nothing. Only the id is taken out of the link and only Google's API is called, so a pasted address can never make the server open another site.
3. Web: the answer becomes a normal file and goes through `pick()`. Preview and save therefore use the same bytes, also when the sheet changes in between. `MonthReview` and the saving do not change.
4. Tests: links (Sheets, Drive, folder, other site, nonsense), not shared, too big, wrong type, no key. Chrome with faked answers, computer and phone.

No migration, no new package.

## To know

- Needs the Drive key on that machine. Without it: the box is not shown, uploading a file works as before.
- **The client's workbook also has salary sheets.** Share it with the software's email only, not "anyone with the link".
- Chrome check with faked answers: `.dev-tools/app/paste-link.mjs`.

## Not now

- The app fetching the sheet by itself every day; links of OneDrive or Zalo.
