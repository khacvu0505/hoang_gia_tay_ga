# Zalo message: who is late, who is absent this morning, and the month so far

Status: **approved by the user 24/12 (sales in the same message; the branch written as "(CN 222 Bình Long)"), built 24/12, not committed.** Tests, lint, build and Chrome (faked answers) pass; the text was written from the local DB, read only. Not sent to the real Zalo: no token.

## Goal (client, told by the user 24/12)

1. The daily Zalo message, for example at 9:00, says **who is late and who is absent this morning**.
2. Tình hình kinh doanh: on the 5th, days 1→4 of this month against 1→4 of last month; on the 25th, 1→24 against 1→24.

## What exists (checked 24/12)

- Message (`apps/api/src/reports/morning.ts`): only **counts** of late and absent. Names only for people late 3 times in 7 days. No sales.
- It is about the **newest day with data** (`reports.service.ts`, `text()`), so at 9:00 it can be about yesterday or older. In the local DB that day is 20/12.
- **The month rule is right already** (`periodsTo`, run for 5 dates): 04/12 → 01–04/12 against 01–04/11; 24/12 → 01–24/12 against 01–24/11; 31/12 → the 31st has no partner in November and is left out.
  The end is the newest day that is over and has approved sổ thu (`lastDaySql`), never today. On the 1st it is the whole month before.
- On Kinh doanh the month comparison is a small line under the revenue; the card "So với kỳ trước" opens on **7 ngày**.
- Thông báo is hidden from the menu since 23/12 ("wait until the client says which reports"). Never sent to the real Zalo: no token here, no receivers, switched off.

## The new message

Attendance is the sample day 20/12 from the local DB; the money is left as "…" because last month is not loaded here.

```
[Hoàng Gia] Sáng 20/12
Có mặt 146/152 · Trễ 10 · Vắng 6

ĐI TRỄ (10)
• Đỗ Thanh Yến (CN 222 Bình Long): vào 07:58, trễ 29 phút
• Bùi Hữu Mai (CN 187 Nguyễn Chí Thanh): vào 07:54, trễ 25 phút
• … (đủ 10 người)

VẮNG, CHƯA CHẤM CÔNG (6)
• Huỳnh Gia Long (CN 26 Xô Viết Nghệ Tĩnh)
• … (đủ 6 người)

KINH DOANH 01–19/12
Thu … · tăng/giảm …% so với 01–19/11 (…)
Giảm nhiều nhất: … −…%, … −…%, … −…%

Xem chi tiết: <link>
```

### Rules

1. **Today only.** Late and absent are about today. No punches from today yet → "Chưa có chấm công sáng nay", never old names under today's date.
2. A shop that has not sent is listed as "chưa gửi"; its people are **not** called absent. Closed shops are left out.
3. "Vắng" at 9:00 means **no punch yet**. Somebody may still come, or have a day off: the app does not know days off. So the heading says "chưa chấm công".
4. Everyone by name, latest first. Zalo allows 2,000 characters: when it gets too long, the rest is "và N người khác" with the link. (Most late + absent in one sample day: 21 people.)
5. Shops by address, as the client calls them, not CN numbers.
6. Sales: the same numbers as the tab "Tháng" (approved lines, same days, shops with a sổ thu on both sides). Fewer than half of the days matched, or nothing at all → only this month's revenue, no line about last month (user, 24/12; it said "Chưa đủ sổ thu tháng trước để so sánh" before).
   The dates always stand in the message, so a late approval shows up as an earlier end day.
7. Taken out of the message: "trễ 3 lần trong 7 ngày" and the number of rows to settle. They stay on the web.
8. Same message at every chosen hour, with the numbers of that moment. Unchanged since the last one → not sent, as today.

### Kinh doanh page

The card "So với kỳ trước" opens on **Tháng** instead of 7 ngày. The other buttons stay. No change to the numbers.

### Settled while building

- Shops that did not send get their own list only when there are any. "N chi nhánh chưa có sổ thu ngày …" stands under the sales, so a missing page does not look like low sales.
- After noon the first line says "Ngày" instead of "Sáng".
- No punches of today and the same sales as last time → not sent again (Tết). With punches of today every day is news.
- The rule "enough days to compare" is in `apps/api/src/sales/change.ts` now, shared with Trợ lý AI.

## Steps

1. `morning.ts` + tests: names, the length limit, nothing from today, shops not sent, whole company closed.
2. The "enough days matched" rule (now only in the web's `compare.ts`) also in the API, with a test on the same cases; `ReportsService.text()` reads today's people and the month.
3. Web: open on Tháng; Thông báo back in the menu under Thiết lập, text on the page says what is sent; first hour shown 09:00 instead of 08:30.
4. Tests, lint, build, Chrome with faked answers. Docs: HANDOFF, demo script part 7.

No migration, no new package.

## What it needs to work for real

- **Attendance must arrive before 9:00.** Files put in after the day are too late for this message. Either their machine sends by itself (`POST /ingest/attendance` is built) or we fetch from their API (not built, waits for their docs), or somebody puts in the file each morning.
- **Yesterday's sổ thu approved before 9:00.** Photos are read at 00:30 and 7:00, a person still approves them.
- Last month's sổ thu or old revenue in the app, else no comparison.
- The server always on, and the Zalo bot token.

## Questions

1. Can their attendance machine send during the morning? (client; decides whether the 9:00 message is possible)
2. Do people have days off or later shifts? Then "vắng" would name people who are simply off. (client)
3. Sales in the same message, or on the web only? Suggested: same message. Everyone on the receiver list then sees the revenue.
