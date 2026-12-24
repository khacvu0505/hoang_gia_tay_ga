# The same sổ thu page twice (Drive and by hand, or two photos)

Status: **built 24/12, not committed** (user: keep it simple, no flow that is hard to understand). Tests, lint, build and Chrome with faked answers pass. Not tried with two real photos of one page.

## Found (tried with the real rules, made-up data)

- 5 lines photographed at noon, all 15 in the evening: **the 5 are counted twice**. Same page with its day misread: **counted twice**. Both also with Drive only.
- The same page with 2 more lines: all 15 wait, nobody is told which 2 are new. The same page exactly: all lines have to be removed one by one.

## What the user sees

| The new photo has | What happens | What the person does |
|---|---|---|
| the same file | "Ảnh này đã có từ trước" | nothing |
| the same lines | left out by the app: "Trùng, đã bỏ qua" | nothing |
| new lines | only those wait | the usual "Duyệt n dòng đọc rõ" |
| the same customer, another amount | that line waits, both amounts shown | **Dùng số mới** or **Giữ số cũ** |
| the same lines under another day | the page waits | right day, or **Bỏ cả trang** |

No new screen. What was counted never changes by itself.

## How (no migration)

- `check.ts`: pages saved before come first, as they are now (corrected, without removed lines). A new page is compared line by line with those of its day: `already`, `changed`, `new_line`. Half of the shorter page is enough to call it the same page. Another day: three or more the same → `page_twice`.
- `already` is saved as removed, without a log: that is how the app's own choice is told from a person's. If the first one is taken away later, the line comes back to wait.
- Dùng số mới: the old line is removed and the new one approved in one step, both logged; its hóa đơn moves along.

## Not covered

- Another day read wrong on a page of one or two lines: too little to compare.
- Pages more than 14 days apart are not compared (as before).
