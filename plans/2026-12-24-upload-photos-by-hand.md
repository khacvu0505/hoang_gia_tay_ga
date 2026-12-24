# Upload sổ thu and hóa đơn photos by hand

Status: **built 24/12, not committed. Migration `20261227000000_photo_upload` run on this machine by the user.** The user asked: check whether it exists; if not, plan and build. Tests, lint, build and Chrome (faked answers: owner on desktop and phone, trưởng cửa hàng on phone) pass. No photo has gone through the real API, database or OpenAI by this road yet.

## Goal (user, 24/12)

When the automatic way is broken and numbers are needed quickly, a person can put the photos in by hand.

## What exists (checked 24/12)

- Photos come in **only from Google Drive** (00:30, 7:00, "Quét ngay"). No upload anywhere; only attendance files can be uploaded.
- The pictures stay on Drive. We keep only the Drive id, so an uploaded picture has no place yet.
- The same page sent twice is noticed already (`page_twice`): its lines wait for a person, money is not added twice.
- When Drive fails 5 times in a run, the **whole** run stops. Uploaded photos would then be stuck behind it.
- Without a Drive key the clock does nothing, so nothing would be tried again at night.

## What to build

**Duyệt sổ thu → button "Tải ảnh lên".** A window:

1. The owner picks the branch (nothing picked at first, a wrong one is easy). A trưởng cửa hàng has only their own store.
2. Pick or drop many photos at once, sổ thu and hóa đơn together: the app sorts them, as with Drive.
3. A list of the photos uploaded in the last 7 days with what happened: đang đọc · trang sổ thu (link) · hóa đơn · chưa rõ loại (owner picks) · không đọc được (why). The owner can take a photo away, for a wrong branch.

From there it is the same road as Drive: read, checked, Duyệt sổ thu. Nothing is counted without the same rules.
The menu shows Duyệt sổ thu as soon as reading is switched on, also before the first photo. Kết nối phần mềm has a link to it: "Ảnh không tự về?".

## How

- Migration `20261227000000_photo_upload` (only adds): table `raw.photo_file` (photo id, the picture, who, when); `raw.photo.drive_id` may be empty.
  The picture is in our database: it must work while Drive does not. About 3–5 MB a photo, meant for emergencies.
- `POST /ledger/uploads` (one photo a call, at most 20 MB, JPG/PNG/WEBP by its content, not by its name), `GET /ledger/uploads`, `POST /ledger/uploads/read` (try again). Also for a trưởng cửa hàng, own store only.
- Same picture again: already read → "đã có rồi". Known but never read (gone from Drive, download failed) → our copy is used and it is tried again.
  When Drive works again and brings the same picture, it is skipped without a warning.
- Reading: a Drive problem stops only the photos that are on Drive. The clock reads waiting photos also without a Drive key.

## Warning (added 24/12, user: "làm như đề xuất")

One line on Tổng quan and Duyệt sổ thu when Drive did not answer in the last scan (which branches, since when) or when reading stopped (why). Its button opens the upload. Nothing on a normal day. Since then with a history in the database: `2026-12-24-scan-history.md`.

## Not covered


- **OpenAI itself is down, out of money or at the monthly limit:** the photo is kept and read later, the window says why. For a sổ thu page there is **Gõ tay sổ thu**: `2026-12-24-type-ledger-page-by-hand.md`.
- HEIC: an iPhone sends JPG by itself when it picks photos on this page (to be tried on a real phone).
- Hosted: does Vercel pass on files this large? Already an open point in `docs/deploy.md`.

## Steps

1. Migration + upload service + tests. 2. Reading and clock + tests. 3. Web + Chrome check with faked answers. 4. Docs. 5. User: run the migration, try one photo.
