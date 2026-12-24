# Hóa đơn: correct the date and plate, and misread less

Status: **built 24/12 (approved by the user the same day), merged into master 24/12 (merge not committed yet), not tried by the user yet.** No migration.

**As built, what differs from the plan below:**
- **Part C (paid trial) is dropped** (user, 24/12: the photos on Drive are the originals, and a trial costs money). Nothing was sent to OpenAI for this plan.
- **B1:** built, then taken out the same night (user): no note about small photos.
- **B2:** only a hóa đơn that is not saved yet is read again, at most one good reading more. A date that is missing on the first reading is not doubtful and is not read again. Only the day is taken from the second reading. 7 days: suggested to the user, not answered.
- **Changed the same night (user):** a day that is wrong only in its year takes the year of the upload, when that makes it at most 7 days old.
- **B3:** reason `bill_date_unsure`. Changed the same day by `2026-12-24-auto-approve-matching-lines.md`: when plate and money match the sổ thu line, the hóa đơn takes the day of the page instead of waiting.

**Problem:** on 24/12 the AI read 3 hóa đơn dated 21/12/2026 as 24/02/2026, 11/12/2016 and "no date". It also missed one plate.
> AI đọc sai ngày cả 3 hóa đơn và thiếu 1 biển số. App chưa cho sửa hai ô này.

## Part A: correct date and plate by hand

- **"Sửa hóa đơn" gets two more boxes:** Ngày and Biển số, beside the photo. A button **Dùng ngày của trang sổ** fills the date in one click.
  > Thêm ô Ngày và Biển số. Có nút lấy luôn ngày của trang sổ, khỏi gõ.

- **API** `PUT /ledger/bills/:id` also takes `date` and `plate`: no future date, not older than 1 year, plate 4–5 digits or empty. Old and new values are logged.
  > Có kiểm tra hợp lệ và ghi nhật ký ai sửa gì.

- **Warnings follow the correction**, but the line **still waits for a person**. The nightly job must keep the corrected values, not go back to the AI's.
  > Sửa xong thì hết cảnh báo, vẫn cần người duyệt. Quét đêm không được ghi đè lại số AI đọc.

- **Bug found on the way:** changing "Ngày của trang" does not refresh "Khác ngày trên hóa đơn", so the warning stays even when both dates are equal. Fixed here too.
  > Lỗi có sẵn: chọn lại ngày trang sổ mà cảnh báo ngày hóa đơn không tự mất.

## Part B: misread less

No method reads bad handwriting 100% right. The aim is fewer mistakes, and **a doubtful value is never shown as if it were sure**.
> Không cách nào đọc đúng 100%. Mục tiêu là sai ít hơn, và chỗ nào nghi ngờ thì app phải nói ra.

- **B1. Warn about small photos.** These were about 462 × 617 pixels; the first test's were at least 1086 × 1448. Below 900 pixels on the short side (my guess), say "Ảnh nhỏ, dễ đọc sai, hãy gửi ảnh gốc". The photo is still read.
  > Ảnh nhỏ thì nhắc gửi ảnh gốc, không chặn. Mức 900 pixel là tôi ước lượng.

- **B2. Check the date by code.** A hóa đơn date after the upload day, or more than 7 days before it, is **doubtful**. The app reads that photo once more, about 0.015 USD, and only then.
  > Ngày vô lý như 2016 thì app tự đọc lại một lần. Chỉ tốn thêm tiền cho ảnh nghi ngờ.

- **B3. Still doubtful:** the date is left empty and the line says "Không đọc chắc ngày hóa đơn". A person fills it with Part A. The app never fills in the page's date by itself.
  > Vẫn không chắc thì để trống cho người điền, app không tự đoán.

## Part C: a small trial first

- Read the **same 3 papers from the original photos** and compare with the screenshots. This shows if size is the real cause. About 0.05–0.10 USD, and the photos go to OpenAI.
  > Đọc thử 3 tờ này bằng ảnh gốc để biết có đúng do ảnh nhỏ không. Cần bạn gửi ảnh gốc và đồng ý.

- The AI's instructions change only if original photos are still misread, because every change needs the full trial again.
  > Chỉ sửa câu lệnh cho AI nếu ảnh gốc vẫn đọc sai.

## Order of work

1. API for date and plate, warnings, nightly job, tests (`review.service.ts`, `ledger.service.ts`).
2. Web form, then a Chrome check with fake data (`LineEditor.tsx`, `ledger.ts`).
3. Trial C, outside the app.
4. B1, then B2 and B3, each with tests (`reading.service.ts`, `check.ts`).
5. All checks, `docs/HANDOFF.md`, `docs/demo-script.md`, `docs/he-thong.html`, and a copy of this plan in `plans/`.
> Làm từng bước nhỏ, phần sửa tay trước vì chắc chắn dùng được ngay.

## Not included

- Revenue: it still comes only from the sổ thu. Hóa đơn already read stay as they are; correct them with Part A.
  > Không đổi cách tính doanh thu. Hóa đơn 045, 049, 050 thì sửa tay bằng phần A.

## Questions for you

1. Can you get the **original photos** of these 3 hóa đơn, and may I send them to OpenAI for the trial?
   > Bạn có ảnh gốc không, và cho phép gửi sang OpenAI để đọc thử không?

2. Is **7 days** right for B2? Older hóa đơn would be marked doubtful. The sổ thu page already uses 7 days.
   > Hóa đơn cũ hơn 7 ngày so với ngày gửi thì coi là nghi ngờ, được không?
