# One Drive folder per branch: the app sorts sổ thu and hóa đơn itself

Status: **built 23/12 (approved by the user the same day), migrated and run on the 8 real photos the same day: 8 of 8 sorted right.** To be committed by the user.

## Goal (user, 23/12)

"Tôi đang hướng tới 1 folder thôi": the person who uploads puts every photo of a branch in one folder, without sorting.

## Today (checked in code)

- The subfolder decides the type (`photos.service.ts`, `KINDS`). A branch folder without both subfolders is refused; photos lying directly in it are ignored.
- The type decides the instructions for the AI, how often a photo is read (sổ thu twice, hóa đơn once) and what is saved. `raw.photo.kind` is required.

## How it will work

```
CN01 (all photos together) ─► sort: sổ thu / hóa đơn / not sure ─► read as today ─► check ─► Duyệt sổ thu
                                              └─ not sure ─► a person picks the type
```

1. **Scan** takes the photos lying directly in the branch folder. Subfolders "Sổ thu" / "Hóa đơn" still work and need no sorting, so today's `CN1` keeps working.
2. **Sort** with the cheap model `gpt-6-luna`: one short question, "which paper is this, and which printed words show it?". The reading instructions stay the same as in the
   trial of 22/12, so that trial stays valid.
   Seen on the user's screenshot of 23/12: the sổ thu page has "SỔ THU" printed on it (photo lies on its side); the hóa đơn has **no title "Hóa đơn"**, but the shop's name
   and a table "TÊN HÀNG & QUY CÁCH / THÀNH TIỀN". So: sổ thu needs the words "SỔ THU"; hóa đơn needs that table heading. Only the Nồi Tay Ga form was seen; the other two brands may print another one.
3. **Not sure = ask.** When the type and the printed words do not agree, or it is another picture, the photo is not read. It waits in Thư mục ảnh: picture + buttons "Sổ thu", "Hóa đơn", "Bỏ qua".
4. **Sorted wrong:** the owner can change the type as long as no line of that photo was approved by a person; it is then read again.

Not chosen: one big instruction for both papers (saves the extra question, but changes the tried wording); sorting by file name (phones name photos IMG_1234).

## Cost

One extra cheap look per photo. In the trial a **full** reading by gpt-6-luna cost $0.011 for 8 photos, so 17,000 photos a month are **at most about $23**, likely less because the answer is
short. **Measured 23/12, see below: about $1.25 a month.** It comes on top of the $43–66 estimate and still fits in the ~$100 told to the client. It counts in the monthly limit.

## Trial 23/12 (8 photos of 22/12, gpt-6-luna, sent with the user's OK)

| Photo size sent | Right and sure | 8 photos | 17,000 photos a month |
|---|---|---|---|
| **small ("low"), chosen** | 8/8 | $0.0006 | **~$1.25** |
| full ("original") | 8/8 | $0.0031 | ~$6.65 |

Small sample: 1 sổ thu, 7 hóa đơn of one brand. Handwritten headings were not tried.

## Steps

Built a little differently: instead of `photo_read.is_sort`, each reading keeps **what it was read as** (`photo_read.kind`, empty = sorting). So a changed photo is read again
without deleting the old readings, and the money spent stays counted. "Đây là sổ thu" / "Đây là hóa đơn" for a photo sorted wrong are on the page Duyệt sổ thu (owner only).
A branch link whose folder holds another folder is refused (link one level too high).


1. **Trial, no app change:** sort the 8 photos of 22/12 (type known) and measure the cost. They go to OpenAI once more, under $0.02. Pass = 8 of 8. Only 1 of the 8 is a sổ thu, so the demo papers are the second test.
2. **Migration** (I write it, the user runs it): `photo.kind` may be empty = not sorted yet; `photo.skipped`; `photo_read.is_sort`, so a sorting answer is never taken for a reading.
3. **API:** scan without subfolders, sort before reading, `PUT /photos/:id/kind` (owner only), cost of both models in the limit. Tests: mixed folder, not sure, other picture, limit reached
   while sorting, type changed, subfolders as before.
4. **Page Thư mục ảnh:** new text (one folder, no subfolders), the list "Ảnh chưa rõ loại".
5. `docs/demo-papers.md`, `docs/demo-script.md`, `docs/setup.md`, HANDOFF.

## Risks

- **A hóa đơn taken for a sổ thu could add money twice.** That is why the printed words must agree too, and the page rules still apply (day, totals, two equal readings). A test covers it.
- **A sổ thu taken for a hóa đơn:** the branch keeps saying "Chưa có sổ thu", so it is seen; then change the type.
- Photos that cut off the printed words will ask a person more often.
- Two papers in one photo are not supported (as today): one paper, one photo.
