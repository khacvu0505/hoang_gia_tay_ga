# One link the client can open any time

Status: **done and online since 24/12: https://api-production-11a3e968.up.railway.app. Sample data loaded, numbers as expected.** Login with both accounts not confirmed yet.

## Goal

The client gets one address and uses the app whenever they want, with sample data. As few accounts, services and settings as possible.

## Choice

- **Railway, one service (API + web) and one Postgres.** The first guide had the web on Vercel, joined with a rewrite file: two accounts and two deploys for the same result.
- **Not Cloudflare:** it has no Postgres of its own (Hyperdrive only connects to one elsewhere), and its containers are a second product to learn. The clocks (photos 00:30 and 7:00, Zalo) need a server that is always on.

## Built

1. `apps/api/src/web.ts`: with `SERVE_WEB=1` the API also gives out `apps/web/dist`, and answers `/api/*` as well as the plain paths. Off by default: on our machines nothing changes. Missing build = it does not start, with a clear message.
2. `scripts/cloud-reset.sh`: also loads the older months and makes `cn01` (same password as `admin`). It **refuses a database that has photos in it**, because that is probably real data (`--photos-too` when it is not).
3. `start:prod` with source maps: Nhật ký hệ thống then names our own files and lines.
4. `docs/deploy.md` rewritten for this.

## Not covered

- Sample dates stop at the day of loading (attendance: 20/12). Load again before an important demo.
- One database for everyone who has the link: two people see each other's changes.
- Real use later: a new project with its own database. Never `cloud:reset` there.
