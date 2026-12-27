# Tay Ga Hoàng Gia — instructions for Claude Code

**Before anything else, read `docs/HANDOFF.md`.** It holds the current state, decisions already made, how to run the
app, data traps, the pre-demo checklist and the next steps. Plans are in `plans/` (one file per change, with a Status line).

**At the end of every session** (or when the user says the work is done for now): update the "Trạng thái" and
"Việc tiếp theo" sections of `docs/HANDOFF.md`, set the Status line of every plan touched, and keep
`docs/demo-script.md` in step with what is on screen.

Working rules:
- If `.claude/rules/` conflicts with this file, this file wins.
- Never run `git commit` or `git push`. Prepare the file list, a commit message and the exact commands; the user runs them.
- Never write to any database (no INSERT/UPDATE/DELETE/DDL, no migrations, no `pnpm demo:reset`, no uploads). Give the
  user the exact command instead. Read-only SELECTs on the local DB are fine.
- Research → plan in `plans/` → user approval → implement step by step → tests → self-review → short summary.
  Small UI/copy tweaks and clear small fixes can be done directly.
- Never invent numbers. Unknown stays unknown; guesses are labelled as guesses (e.g. "Sunday off", "open 8:00–20:00").
- Browser checks (`.dev-tools/`, playwright-core + Chrome): never click anything that writes to the DB (Lưu on rules or
  fixes, Bỏ qua, bulk ignore, upload). Stop only processes you started.
- Checks: `pnpm -r test`, `pnpm -r lint`, `cd apps/web && pnpm build`.
- UI text is Vietnamese, plain words for a business owner; code comments and plans in simple English.
