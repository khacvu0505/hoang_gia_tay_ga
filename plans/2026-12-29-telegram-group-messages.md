# The bot speaks up in the group: wrong photo, missing sổ thu

Status: **PLAN, waiting for the user's approval (29/12/2026).** Nothing built, except one sentence of the sorting question (part A, covered heading). This is step 3 of `2026-12-29-photos-by-telegram.md`. The summary message to the user stays "later".

## Goal
1. A photo that is neither sổ thu nor hóa đơn: the bot replies to it in the group and names the sender, within seconds.
2. No sổ thu photo today: at 20:00 the bot reminds the whole group (no single person; staff change shifts).

## What is there now
- Each photo is sorted a few seconds after it came (`TelegramService.tick` → `ReadingService.sort`). The answer is kept in `raw.photo_read`.
- `sortedKind` (`reader.ts`) makes `other` without the printed table a sổ thu, because a plain notebook is often called `other`. The first real sổ thu by Telegram (29/12) was one of these. **So `other` alone must never cause a message.**
- A wrong photo counts as a sổ thu until 22:00. Without part A the reminder would stay silent because of it.
- Who sent a photo is not kept (`readUpdate`).

## Part A: recognise a wrong photo (first, it decides about the rest)
- One more answer in `SORT_SCHEMA`: `handwritten_table` = a handwritten list with plates and amounts is visible.
- Wrong = `other`, no printed title, no printed table, **and** `handwritten_table: false`. `sortedKind` then says null: it waits on Duyệt sổ thu, as unclear photos do today.
- Older answers do not have the field: they keep today's rule.
- **A hóa đơn with a covered heading (seen 29/12): built 29/12 after the user's yes, not committed.** A business card lay over "TÊN HÀNG & QUY CÁCH", so a person was asked. Now one of the two headings is enough (`SORT_PROMPT`, `reader.ts`; `sortedKind` did not change). With the exact text of the app: 1 covered hóa đơn 8 of 8, 7 others 28 of 28, 2 sổ thu 16 of 16. A photo sorted before this is not asked again.
- **Gate, before any message is built:** a script in `.dev-tools/` asks the sorting model about real photos (sổ thu, hóa đơn, wrong ones: a bike, a transfer screen, a blurred page) and prints a table. Wanted: **no real paper called wrong**. A missed wrong photo is acceptable, a false alarm is not. If it fails: change the question and try again, or stop here.

## Part B: reply to the wrong photo
> [Lan] ơi, ảnh này không thấy rõ là sổ thu hay hóa đơn. Bạn xem lại giúp, nếu nhầm hoặc bị mờ thì gửi lại ảnh đúng nhé.

- Sent after sorting, as a reply (`reply_parameters`, `allow_sending_without_reply` in case the photo was deleted meanwhile).
- The name is a mention by id (`tg://user?id=…`, HTML, name escaped). Works without a username for members of the group. Anonymous admin (`sender_chat`): no name, only the reply.
- Up to 3 wrong photos at once: one reply each. More: one message with the number, so the group is not flooded (limit: 20 messages a minute in a group).
- Only for photos sent in the last 2 hours. If the AI was off and sorts them late, nobody is called at night; they wait on Duyệt sổ thu.
- The photo is kept. The bot never deletes.

## Part C: reminder at 20:00
> Hôm nay chưa thấy trang sổ thu. Nhờ chi nhánh chụp và gửi giúp. (Đã nhận 18 hóa đơn.)

- For each group linked to a branch. Not when the branch is closed that day (Lịch nghỉ).
- "There is one" = a photo of this branch sorted as sổ thu that came today **after 12:00** (answer 1), by Telegram or uploaded by hand. The day on the page is only read at 22:00.
- If the AI is off, at its limit, or photos of today are still not sorted: no reminder, a line in the system log. Never "missing" when we do not know.
- App off at 20:00: still sent when it is back within 60 minutes (`dueTimes`, as for Zalo). Once a day per group, also after a restart.
- The time is fixed in the code for now. No settings page until the pilot asks for one.

## Data (one migration, only adds, run by the user)
- `raw.telegram_photo`: `sender_id`, `sender_name` (both may be empty), `warned_at`.
- `core.telegram_group`: `reminded_on` (date). Written before sending: better no message than two.

## Files
| File | Change |
|---|---|
| `photos/reader.ts` | new answer, rule, `wrongPhoto()` |
| `telegram/telegram.ts` | sender in `readUpdate`; `send` with reply and mention |
| `telegram/telegram.service.ts` | keep the sender; after sorting call the notices |
| `telegram/telegram.notices.ts` (new) | parts B and C |
| `telegram/telegram.listener.ts` | the 30 s clock also asks for the reminder |
| `schema.prisma` + migration, specs, `docs/setup.md`, `docs/HANDOFF.md` | |

## Steps (shown to the user after each)
1. Part A with the trial on real photos. **Stop and show the table.**
2. Migration and the sender.
3. Part B, tests, try in group CN1.
4. Part C, tests, try in group CN1.

Step 2 of the main plan (link groups on the screen) comes **before** this one.

## Tests
Real notebook called `other` → no message · wrong photo → one reply, also after a restart · 4 wrong at once → one message · name with `<` or `&` · anonymous admin · photo deleted before the reply · sorted 3 hours late → no message · only a wrong photo today → reminder is sent · sổ thu sent at 08:00 only → reminder is sent · closed day → none · AI off → none · two apps or a restart at 20:00 → one reminder · one group fails → the others still get theirs.

## Risks
- **False alarm** annoys staff and they stop reading the bot: that is why the gate comes first.
- The new question changes the sorting prompt, which was tried before with its own wording: old cases are in the trial too.
- The sender's name and Telegram id are personal data: kept in the database only, not shown on a page, not logged.

## Answers of the user (29/12)
1. Yesterday's page can come in the morning: **yes. Only a sổ thu sent after 12:00 counts for today.**
2. Wrong photos for the trial: **the user sends them after the 22:00 reading was checked.** Into a folder on this Mac, not into the group (there they would be taken as sổ thu and read).

## Trial of part A, first round (29/12, `.dev-tools/sort-trial.mjs`, under $0.01)
Same model and small copy as in the app, the new answer added to the question. Each picture asked several times.

| Picture | Called wrong |
|---|---|
| Real sổ thu (1 page, a plain notebook; upright and turned both ways) | 0 of 24 |
| Real hóa đơn (3) | 0 of 9 |
| Wrong: cat, scrap metal, transfer screen (name and account covered first) | 11 of 11 |
| The sổ thu made very blurred | 0 of 8 |
| One hóa đơn made very blurred | 1 of 3; otherwise taken as a sổ thu |

**Good so far, not enough to pass the gate:** only 1 sổ thu page and 3 hóa đơn. Still to try: sổ thu of other branches, a page with 20 or more rows, other handwritten paper (a parts list, a note), a photo of a bike. A blurred paper is not caught reliably, so the message must not promise it.

**Second round (29/12), either printed heading is enough:** the hóa đơn under a business card: hóa đơn 8 of 8 (today's question: asked a person). 7 other hóa đơn: 28 of 28. 2 plain-notebook sổ thu (CN01, CN21): sổ thu 16 of 16. Not tried again with this wording: the wrong photos (no longer in the folder). A rule "a card means hóa đơn" was asked about and not taken: a card can lie on a sổ thu, or be the only thing in the photo.
