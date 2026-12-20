# Team link: web on Vercel, API + Postgres on Railway

Status: **code + guide done 2026-12-20** (approved: "ok làm theo đề xuất đi"); deploy itself = user, not done. **Later the same day the user chose to keep running locally**; this stays ready but unused. Claude prepares code + guide; the user creates accounts,
sets secrets, deploys and loads data. Claude never deploys or writes to the cloud database.

## Why this split (checked)
- Web = static Vite build; calls `/api/...` (proxied by Vite locally, `apps/web/vite.config.ts:10`) → fits Vercel,
  with a preview link per PR.
- API = long-running NestJS (uploads in memory, `ingest.controller.ts:42`; `node dist/main` after `nest build`) → a
  normal server host (Railway), not a Vercel function (cold starts, body-size limit).
- DB = Postgres 16 with Prisma migrations (`apps/api/prisma/migrations`) → Railway Postgres next to the API.
- Railway `railway.json` / `railway.toml` are deprecated (hard cutoff 2026-12-01, docs.railway.com/config-as-code) →
  **no config file**; the guide lists the dashboard settings instead.

## Code changes (small, all local)
1. Web `src/api.ts`: base URL = `VITE_API_URL` (set on Vercel) or `/api` (local, unchanged).
2. API `src/main.ts`: CORS from `WEB_ORIGIN` (comma list) + optional `WEB_ORIGIN_PATTERN` (regex, for Vercel preview
   URLs). Pure helper + unit test. Local default unchanged (`http://localhost:5173`).
3. `apps/api/.env.example`: the two new variables.
4. `scripts/cloud-reset.sh`: like `demo-reset.sh` but for a database URL given by the user (wipe + seed.sql via
   `psql` in Docker + upload the 2-week file to the API URL). `--dry-run`, and the user must type the DB host to go on.
5. `docs/deploy.md`: step-by-step for the user, each command marked read-only or changing.

## Risks to tell the user
- **No login in the app yet**: anyone with the API URL can upload or change rules. Fake data only; reset when needed.
  Protect the web link (Vercel Deployment Protection — plan availability not checked).
- **One shared database** for the whole team (and all preview links).
- 22 real branch names/addresses are in the seed.
- The project must be committed and pushed to GitHub first.

Checks: unit test for CORS helper, `pnpm -r test`, `pnpm -r lint`, web build with and without `VITE_API_URL`,
local app still works (0 server writes), `cloud-reset.sh --dry-run`.

## Done
1–5 as planned, plus root `package.json`: `"engines": {"node": ">=24"}` (seed needs it) and `pnpm cloud:reset`.
Checked: CORS (local origin allowed, other origin refused), web build with `VITE_API_URL` (trailing `/` dropped),
`cloud-reset.sh --dry-run` (no password printed; refuses localhost; wipe SQL identical to demo-reset). Not checked:
anything on Vercel/Railway themselves (marked "kiểm tra lại" in `docs/deploy.md`).
