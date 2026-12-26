# Trợ lý AI: easier to notice

Status: **built 26/12, committed (`d5cb9fe`): only the menu item.** Look chosen by the user (mẫu B, from mock-ups). The card on Tổng quan was built, seen by the user in the app and **taken out again the same day (user, 26/12)**: do not bring it back without asking.

## Why

User, 26/12: should the item move, or how do people learn that it exists? It looked like any page of the menu, and its ready questions were only visible after opening it.

## What

- **Menu:** stays in its place. Pale orange block with a border and a second line "Hỏi doanh thu, chấm công".
- Only for who can use it today (owner, switched on). No API change, no migration.

**Orange:** the look rule keeps orange for this period, the chosen item and the main button. The user chose orange here after being told so: Trợ lý AI is the one exception.

## Files (`apps/web/src`)

`shell/Sidebar.tsx`, `look/look.css`.
