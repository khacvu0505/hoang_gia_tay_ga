# Thông báo: the owner sets how and when, the server sends by itself

Status: **the message text was replaced 24/12, see `2026-12-24-morning-message.md`.** **built 2026-12-22, tested with a fake Zalo and faked browser answers. Migration
`20261222120000_reports` run by the user the same day. Nothing was sent to the real Zalo yet: needs a bot token.** The user's answer to this plan: 1, 2 or 3 sends a day as the owner likes, usually two (start and
end of the shift), choose the hours and the platform. So: up to 3 hours, shown first as 08:30 and 18:00 (guesses); platform = Zalo, Email greyed "Sắp có". A first version (the page shows the message + "Chép tin") was built the
same day, but the user meant something else: "setup cách gửi, thời gian gửi … msg này thì không cần show ở đây, sẽ làm flow chạy tự động
(cron) theo cách chủ sở hữu setup". The message text (`apps/api/src/reports/morning.ts`) stays and is what gets sent.

Channel: **Zalo Bot** (made with "Zalo Bot Manager"); the company has no Zalo OA. Rule: simple first.

## The page (`#/notifications`, chủ công ty only)

1. **Tự động gửi báo cáo chấm công**: on / off.
2. **Giờ gửi mỗi ngày**: 1 to 3 times (Vietnam time). Every change is saved at once.
3. **Gửi qua**: Zalo (Email later). One status line: "Đã nối" or "Chưa nối, cần kỹ thuật viên".
4. **Người nhận**: names, "Bỏ". **Thêm người nhận** shows a 6-digit code: "Mở Zalo, vào bot …, nhắn mã 482 913". The name appears by itself.
5. **Gửi thử**: sends the current message now. Under it: "Lần gửi gần nhất: 08:30 23/12, đã gửi 2/2 người", or the reason it failed.

Not on the page: the message text, the bot token.

## How it runs

- A timer inside the API looks at the clock every minute. No new package. It works only while the server runs, so real use needs the app online.
- Once per planned hour, also when two servers run or one restarts: the hour is claimed in the database before sending. After a restart it
  still sends if less than 1 hour late. An hour that had already passed when it was set waits for tomorrow.
- **Message the same as the last one sent → not sent**, and the page says so (no repeat of old numbers; quiet at Tết). So the evening
  message goes out only when somebody put in a file, or settled rows, since the morning.
- One person fails → the others still get it; the error is kept. No automatic repeat, to avoid double messages.
- Receivers: online, Zalo calls `POST /zalo/webhook` (public route, checked by the secret header `X-Bot-Api-Secret-Token`). On a local machine
  the API asks Zalo (`getUpdates`) while the code is on screen. A code works once, for 10 minutes. Other messages to the bot are ignored.
- Server variables: `ZALO_BOT_TOKEN`, `ZALO_WEBHOOK_SECRET`, `WEB_URL`. Without a token the page works and saves, but nothing is sent.

Tables (migration only adds): `core.report_setting` (one row: on/off, time), `core.report_receiver` (name, chat id), `core.report_log`
(day, data date, sent / failed, reason).

## Facts from the Zalo Bot docs (read 22/12, bot.zaloplatforms.com/en/docs)

- Webhook must be https and public; `getUpdates` is for development only and does not work while a webhook is set.
- Text 1–2,000 characters. Free plan: 3,000 messages a month, 50 people per bot. Groups: beta.
- No link format that opens a bot with a code is documented → the person types the code.
- **Not stated: may the bot write first to someone who has not written for some days?** Only the trial shows it. If not (code 422), the page and
  timer stay, only the sender changes.

## Steps

1. Take the message and "Chép tin" off the page, and the route `GET /reports/morning`. Migration, settings, timer logic + tests (fake clock, fake Zalo).
2. Zalo sender, code, webhook + tests. 3. The page. 4. Browser check with faked answers, docs, deploy guide.
5. User: migration, bot token in `apps/api/.env`, real "Gửi thử".

## Later, only if asked

Evening message, sales (after KiotViet), a message per store for each trưởng cửa hàng, e-mail.
