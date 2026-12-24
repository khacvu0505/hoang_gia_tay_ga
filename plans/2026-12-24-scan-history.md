# Scan history, one retry, and a button to scan again

Status: **built 24/12, not committed. Migration `20261229000000_photo_scan` run on this machine by the user.** Tests, lint, build and Chrome with faked answers pass. First real scan 24/12 10:57: caught up for 07:00 by itself, 1 folder, no new photos, no errors. A real error with its second try has not been seen. (user: "làm thêm cái này đi": history per day; on an error retry once, then show the error and its reason; a resync button).

## Found

- Only the last scan is known, in memory. Drive errors and OpenAI outages are not retried before the next planned scan.
- When fewer than 5 calls to OpenAI are lost, photos stay unread and nothing says why.
- A server that is off at 00:30 and 7:00 misses the scan of that day.

## What to build

1. **Table `raw.photo_scan`** (migration `20261229000000_photo_scan`, only adds): one row per scan: when, planned or by button, tries, photos added, problems, why reading stopped.
2. **One retry.** Drive: only the branches that failed, after 2 minutes (planned) or 5 seconds (button; pressing it also ends the 2 minutes). OpenAI: what was lost, after 30 seconds, also when it says "too many calls". Not when the key is wrong or the monthly limit is reached: that needs a person.
3. **Catch up:** the server was off at the planned time → it scans within a minute after it is back, once.
4. **Kết nối phần mềm → Thư mục ảnh: "Lịch sử quét ảnh"**, 14 days: ✓ thêm n ảnh · ✓ không có ảnh mới · ✕ lỗi, with the reason under it · ✕ không chạy. "Quét ngay" beside it, and on the card.
5. The warning line gets its data from the table (survives a restart), says the reason, and has **Quét lại** for the owner.

## Steps

1. Migration, scan, clock, reading + tests. 2. Web + Chrome with faked answers. 3. All checks, docs. 4. User: run the migration, press Quét ngay once.
