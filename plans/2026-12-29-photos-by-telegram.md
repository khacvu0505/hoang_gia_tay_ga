# Photos of the branches by Telegram

**Status:** written 29/12, **approved 29/12, with the two points at the end (sort when a photo comes, read at 22:00, late ones at 07:00; pictures kept for good). Step 1 built and tried with the real bot 29/12 (2 groups, 10 photos, all read right; details in HANDOFF). Step 2 built 29/12 (layout A), tests pass, page seen on the real data; the red warning, Đọc ngay and linking a new group are to be tested with the real bot on 30/12 (list in HANDOFF). Needs migration `20270107000000_telegram_group_bot`. Drive scan taken out at the same time (user, 29/12), earlier than step 6. Next: step 3, own plan.** The client refused Google Drive and an own chat app (29/12). Trial with a script and results: `docs/HANDOFF.md`, "Photos by Telegram, trial".

## Goal
One Telegram group per branch. Staff send the photos of the day (1 sổ thu page, sometimes 2, and the hóa đơn). They go straight to **Duyệt sổ thu**. A branch without a sổ thu is reminded, and the user gets one summary at the end of the day.

## What was found in the code (29/12)
1. **Most of it exists.** `PhotoUploadService.add` (`apps/api/src/photos/upload.service.ts`) takes a picture and a branch, keeps the picture in `raw.photo_file`, and knows a picture sent twice. `ReadingService.start(branchId)` then sorts it (sổ thu / hóa đơn / neither) and reads it, within the monthly limit. Telegram only has to bring the picture.
2. The same page photographed twice is left out line by line (`check.ts`: `already`, `page_twice`). Two different pages of one day are both counted. No test names "two pages, one day": add one.
3. To copy: the Zalo webhook with its secret (`reports.controller.ts`), the 6-digit code for a receiver, the clock (`reports.timer.ts`), one log row before sending so that nothing goes twice (`sendPlanned`).
4. `ReportReceiver` has a channel, today only `zalo`; `sendAll` sends to every row and must then filter by channel.
5. "Is it a sổ thu" is known only after the AI has sorted the photo. With reading off, or at the limit, the app **cannot** say that a sổ thu is missing.

## Facts from Telegram's docs (core.telegram.org/bots/api, read 29/12)
- `setWebhook` with `secret_token`; the header is `X-Telegram-Bot-Api-Secret-Token`. A call that is not answered with 2xx is repeated. With a webhook, `getUpdates` does not work: **this machine and the link need two different bots** (same trap as Zalo).
- Files up to 20 MB. A download link lives at least 1 hour, `getFile` gives a new one.
- No message when somebody deletes a photo. Found by trying: `copyMessages` fails as a whole when one is gone, `forwardMessage` one by one tells which.

## How it works
**Receiving.** `POST /telegram/webhook` writes one row per photo (group, message number, file id) and only then answers 200. Downloading follows; a row not finished is tried again by the clock, so a restart loses nothing. About 5 seconds after the last photo the bot answers in the group "Đã nhận 12 ảnh." and reading starts for that branch.

**Linking a group.** Kết nối phần mềm → card **Nhóm Telegram**: groups the bot was added to, each with a box "Chi nhánh nào?" (filled in from the group's name when it is clear, the owner confirms). A group that is not linked is not read; the bot says so there. Nobody outside can put photos into the books by adding the bot to a group of their own.

**Sổ thu of today** = a photo of this branch sorted as sổ thu, not deleted, whose page has today's date, or whose date could not be read. Yesterday's page sent today does not count for today, and the message names its date. Branches closed that day (Lịch nghỉ) are left out.

**Reminder** in the branch's group (20:00, to be decided), only when needed:
> Hôm nay chưa thấy trang sổ thu. Nhờ chi nhánh chụp và gửi giúp. (Đã nhận 18 hóa đơn.)

**Summary** to the user (20:30, to be decided), text and link, no photos: 22 x 25 photos are 550 a day.
> Ngày 29/12: đủ sổ thu 20/22 chi nhánh, 487 ảnh
> Thiếu sổ thu: CN05 (có 18 hóa đơn), CN17 (chưa gửi gì)
> Cần xem: 2 ảnh chưa rõ loại, 1 hóa đơn bị xóa trong nhóm
> [link Duyệt sổ thu]

If reading is off or stopped, both say "chưa phân loại được ảnh", never "thiếu sổ thu".

**Deleted photos** are looked for just before the reminder and the summary.
| When deleted | What happens |
|---|---|
| Not read yet | left out (`skipped`) |
| Read, sổ thu or hóa đơn made from it | nothing changes by itself; "Đã bị xóa trong nhóm" on Duyệt sổ thu, a person presses **Bỏ** or **Giữ** |

Checking needs a chat to copy into. Not the user's own (they would see photos come and go): one extra muted group **Kho ảnh** with only the user and the bot, chosen in the same card. Copies are deleted at once.

## Data (one migration, only adds)
`core.telegram_group` (chat id, title, branch or "kho"), `raw.telegram_photo` (chat, message, file id, sent at, photo id, tries, error, gone at; unique by chat + message), `core.telegram_setting` (on/off, two times), `core.telegram_log` (day + kind + group, unique), `telegram` added to `ReportChannel`. Settings: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`. The token is never logged or shown.

## Steps (each with tests, shown to the user before the next)
0. **Try first, with the script:** a Kho ảnh group (how many copies a minute are allowed there: the docs say 20 messages a minute into a group), and one sổ thu page with 20 or more lines read by the app's AI.
1. Migration, webhook, receiving, download with retry. On this machine: `getUpdates`, like Zalo.
2. Card **Nhóm Telegram**: link groups, choose Kho ảnh, last photo of each group.
   - **Warn when the bot is removed from a group or is no longer admin (user, 29/12).** Telegram tells it with `my_chat_member`, which is asked for already (`telegram.ts`) but its status is not looked at yet. Keep the status on `core.telegram_group` (new column), show it in red in the card. Later also in the summary message.
   - The user is not a member of the 22 groups, so the card is the only place to see this. The client makes the groups; **we make the bot** (user, 29/12): one for the real app on Railway, the present one stays for tests.
3. Reminder and summary, page **Thông báo**: two times, on/off, receiver by the 6-digit code.
   - Reminder, and a reply to a wrong photo that names the sender (user, 29/12): own plan, `2026-12-29-telegram-group-messages.md`.
4. Deleted photos.
5. Pilot with **1 real branch** for some days, then the others.
6. ~~After the pilot:~~ done 29/12 with step 2: take out Drive (scan, folders, texts), change `docs/demo-script.md`, `docs/he-thong.html`, `docs/deploy.md`.

## Risks
- **Telegram can be blocked again** (ordered in 05/2025, works now). Second way: Tải ảnh lên, today only for owner and accountant.
- **Space:** a photo is about 180 KB, so 550 a day are about 3 GB a month. Railway Hobby seems to allow 5 GB for a database disk (pricing page, not checked in the account). Fine for a pilot (1 branch: about 135 MB a month). **Before all 22: move pictures to separate storage**; its own small plan.
- **Privacy:** photos with customers' phones pass through Telegram and stay in the groups. Everyone in a group sees them.
- Reading cost does not change: the same photos as planned with Drive.

## Not in this plan
Chat inside the app, video and voice, reading old messages of a group, photos sent privately to the bot.

## Answers of the user (29/12)
1. Reminder 20:00 and summary 20:30: **ok**.
2. "Delete after 30 days; or can they be kept for good?" The question was about a photo deleted in the group; the answer is about how long we keep pictures. **Proposed: keep them for good**, in a Railway bucket: $0.015 per GB a month, up to 1 TB on Hobby (docs.railway.com/storage-buckets/billing, read 29/12); sending into it counts as traffic, $0.05 per GB. At 3 GB a month that is about $0.5 a month after one year. The database disk is $0.15 per GB and 5 GB on Hobby (docs.railway.com/pricing/plans), full in under 2 months. Deleting after 30 days would also take away the proof behind a line on Duyệt sổ thu.
3. Summary message: **later**. The reminder in the group comes first; step 3 is split.
4. AI reads **once a day at 22:00**.

## Step 1 as built (29/12), and where it differs from above
- **No webhook:** the API asks Telegram all the time (`getUpdates`, `telegram.listener.ts`), here and hosted. No public address, no secret, nothing to register. Needs the always-on Railway plan. Still one bot per place.
- It is started by `main.ts` only: some tests start the whole app with the real `.env` and would take the photos.
- Migration `20270106000000_telegram_photos` has only the two tables needed now (`core.telegram_group`, `raw.telegram_photo`); settings and log come with step 3.
- A photo that cannot be downloaded is tried again after 30 s, 1, 2, 4 … 60 minutes, for 48 hours; then the group is asked to send it again.
- Clock: 22:00 and 07:00 (`scans.ts`), also for Drive. New `ReadingService.sort(branch)`: only says which paper it is.
- A photo uploaded by hand is still read at once, with everything that waits for the same branch, no longer for all branches.
- **Not yet (step 2):** a group without a branch is only noted; photos sent there are not kept and nobody is told. Until then the link is one SQL line, run by the user.

## Step 2 as built (29/12), and where it differs from above
- **Layout A (list)**, chosen by the user from two pictures: card "Sổ thu, hóa đơn từ Telegram" on top, **Cần xử lý** only when something is wrong, then a table of all branches by brand. Popups in the middle. Code: `apps/web/src/sources/TelegramGroups.tsx`, `GroupWindows.tsx`, `telegram.ts`; API `apps/api/src/telegram/telegram.groups.ts`, `telegram.controller.ts` (owner only; `GET /telegram/health` also for Kế toán).
- **Đọc ngay** reads every waiting photo of all branches, the same as the clock. Since 30/12 (user) also for one branch, in its window **Xem**: `POST /ledger/uploads/read` with `{ branchId }`. Progress: `sources/ReadProgress.tsx`, counted from the photos that still wait; sorting new photos is not shown as reading.
- A waiting group can also be linked in the window **Xem** of a branch without a group (user, 30/12); the window stays open and goes on to Đọc ngay.
- The bot's place in each group is kept in `core.telegram_group.bot` (`ok`, `member`, `out`): from `my_chat_member`, and asked again at start and every 6 hours. "No connection to Telegram" is shown only after 10 minutes.
- A group without a branch is told **once** that its photos are not kept (`told_at`). After linking, the bot confirms in the group and asks for the earlier photos again.
- The branch is **not** filled in from the group's name: a wrong guess is worse than one more press. The popup says to look at the address on the hóa đơn.
- The warning on Tổng quan and Duyệt sổ thu now speaks of Telegram, not Drive.
- **Not here:** the group Kho ảnh; it comes with step 4 (deleted photos).

## What answer 4 changes
- **To confirm:** at 20:00 the app must know which photo is a sổ thu. Sorting and reading are two calls already (`SORT_MODEL` gpt-6-luna, `MODEL` gpt-6.2-sol, `reader.ts`), and every photo is sorted once anyway. So: **sort when a photo comes, read at 22:00**. No extra cost. `ReadingService` needs a "sort only" run.
- At 20:00 the date on the page is not known yet. The reminder goes by "a sổ thu photo came today"; a page of yesterday sent today is noticed only after 22:00.
- A photo deleted before 22:00 is never read: deleted ones are looked for just before reading. Only one deleted later waits for a person (default, not answered by the user).
- `TIMES` in `scans.ts` is 00:30 and 07:00 today. **To confirm:** 22:00, and 07:00 kept only for photos that came after 22:00; otherwise they wait until the next evening.
