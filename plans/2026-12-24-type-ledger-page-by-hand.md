# Type a sổ thu page by hand, from its photo

Status: **built 24/12, not committed. Migration `20261228000000_page_by_hand` run on this machine by the user.** Together with `2026-12-24-upload-photos-by-hand.md` (user: "làm chung branch này luôn đi"). Tests, lint, build and Chrome with faked answers (owner on desktop, trưởng cửa hàng on phone) pass. No page typed in the real app yet.

## Goal

When OpenAI is down, out of money or cannot read a photo, the money of the day can still be entered.

## Decision: typed from the photo, not on an empty page

Duyệt sổ thu → Tải ảnh lên → a photo that was not read → **Gõ tay sổ thu**. The page opens with the photo on one side and an empty line on the other.

- The person has the paper in front of them, and whoever checks later too. Every other page works the same way.
- The page belongs to the photo, so the software does not read that photo afterwards: **the money cannot come in twice**.
- No photo at all = not possible. A paper page can always be photographed.

## How

- Migration `20261228000000_page_by_hand` (only adds): `core.ledger_page.by_hand`.
- `POST /ledger/photos/:id/type` makes the page, `POST /ledger/pages/:id/lines` adds a line, `POST /ledger/pages/:id/untype` gives the photo back to the software (only while there is no line). Also for a trưởng cửa hàng, own store.
- A typed line goes through the same checks as "Duyệt dòng này" (day, amount, phone, plate) and counts at once: a person wrote it. It is logged with who and what.
- The line number is sent along: the same line saved twice (weak network), or two people on one page, is refused.
- Photos that came from Drive but were not read are in the list too: OpenAI can be down while Drive works.

## Money twice: what stops it

| Case | What happens |
|---|---|
| OpenAI works again | A typed page is not read any more; what a call under way still brings is not used |
| Another photo of the same page, sent before or after | Lines that are there already are left out, only new or different ones wait: `2026-12-24-same-page-twice.md` |
| The page was read already from another photo, and is now typed | A warning with a link to the other page of that day (a day can really have two pages, so it is not refused) |
| Hóa đơn read later | Joined to the typed line by the usual rules, never adds money |

## Not covered

- Typing a hóa đơn by hand: it adds no money, only the list of work. Its photo is kept and read later.
- Adding a line the software missed on a page it read itself.

## Steps

1. Migration, API, tests. 2. Web, Chrome check with faked answers. 3. All checks, docs. 4. User: run the migrations, type one page.
