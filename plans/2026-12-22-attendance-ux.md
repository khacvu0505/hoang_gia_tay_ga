# Chấm công: from "how many" to "who" in one click

Status: **built 2026-12-22, waiting for user review** (user: problems first).

User (22/12) asked for ideas to make the page easier for an admin, then picked items 1, 2 and 4 of the list.
Items 3 and 5 (split "Cần chú ý", remove repeated parts) wait for client feedback at the demo.

## Today (checked in the code and on screen)

- Cards are plain numbers (`dashboard/parts.tsx:44`). To see who the 6 absent people are, you open branches one by one.
- The branch table is always CN01 → CN22 (`dashboard.service.ts`, `ORDER BY b.code`), with no sorting. On 20/12 CN22 has
  2 of 5 people late and sits last.
- After an upload the only link in the result goes to Lỗi dữ liệu (`UploadPage.tsx`, "Kết quả").
- `GET /dashboard/people?date=` without a branch already returns the whole company (152 rows) with every field needed.

So this is **web only**: no API change, no DB change, no change to how anything is counted.

## Changes

### 1. Click a card → list of people

- Có mặt, Đi trễ, Vắng, Về sớm, Thiếu giờ ra open the drawer that branches use today, for the whole company:
  title "Vắng · 20/12/2026 · toàn công ty (6)", plus a **Chi nhánh** column.
- Filter row: Tất cả / Có mặt / Trễ / Vắng / Đúng giờ / Về sớm / Thiếu giờ ra, with counts. The same row is used when a branch is opened.
- Other cards: Tỉ lệ đúng giờ, Trễ trung bình → the late list; Chi nhánh chưa gửi → the branch table; Lỗi dữ liệu → that page.
- Cards get a hand cursor, a hover border and a small "Xem ›", and work with the keyboard (Tab, Enter).
- Tổng quan shows the same cards: there a click goes to Chấm công with that list open (`#/attendance?list=absent`).
- The filter rules live in one small file with tests: each list must have as many people as its card says.

### 2. Branch table: problems first

- Default order: Chưa nhận first, then most (trễ + vắng), then code. Closed branches last.
- Click a column title to sort by it. Switch "Chỉ hiện chi nhánh có vấn đề (n)", off by default. Zeros are grey.
- "Có vấn đề" = no data, or anyone late, absent, early, or missing a check-out.

### 4. After an upload → see the result

- Button **"Xem chấm công ngày 21/12/2026 ›"** in the result card, opens `#/attendance?date=2026-12-21`.
- File with several days: opens the last one. No new punches: no button.
- An unknown or out-of-range date in the link falls back to the newest day.

## Order

1 (rules + tests → drawer → cards → Tổng quan) → 2 → 4 → checks → docs. One step at a time.

## Checks

- Unit tests: list filters against card numbers, branch order, reading the link.
- `pnpm -r test`, `pnpm -r lint`, web build.
- Browser, read-only: on 20/12 each list has 146 / 10 / 6 / 10 / 4 people; phone width; dark mode.
- `docs/demo-script.md` part 2 gets the new click and the new branch order. All numbers stay the same.

## Risks

- The demo is 22–23/12 and shows this page. Numbers do not change, but the branch order does.
- One person can be in two lists (late and left early), so the lists do not add up to 152. The filter counts make that visible.

## Done (2026-12-22)

As planned. Rules in `apps/web/src/dashboard/dayLists.ts`. Small differences:
- Ties in the branch order go by về sớm + thiếu giờ ra before the code, so branches with nothing wrong are at the bottom.
- A one-status list (Trễ, Vắng, Đúng giờ) hides the Trạng thái column; on phones the staff code is hidden too.
- Minutes (Trễ, Về sớm) come before Vào / Ra, and are left out when nobody in the list has any. The drawer is 820 px wide.

Checks: web 71 tests (was 59), API 131, lint and build clean. Browser, read-only, on 20/12: lists 146 / 10 / 6 / 10 / 4 =
cards; keyboard; links with a date, list, branch and a wrong date; phone and dark. The upload button was checked with a
fake API reply, not a real upload. "Có vấn đề" gives 17 of 22 branches on 20/12, because one early leaver is enough.

## Questions for the user (1 answered: problems first; 2: built now)

1. **Branch order**: problems first by default (suggested), or keep CN01 → CN22 and only add sorting?
2. **When**: now, or after the demo? Suggested: now only if there is time to walk through the page once before the meeting.
