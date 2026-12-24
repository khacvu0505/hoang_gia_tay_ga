# Demo link without a login

Status: **code built 24/12, not committed.** The user asked for the quickest version. Tests, lint, build and Chrome with faked answers pass. Not tried on Railway.

## Goal (user, 24/12)

- The client opens the link and is inside at once. No login page. Remembered with a cookie.
- `?dev=true` in the address shows the normal login page.
- The real version keeps the normal login, with no code to put back.

## How it works

| Address | What happens |
|---|---|
| `https://<link>/` | Has a cookie: stay logged in. No cookie: logged in by itself as the account named in `DEMO_LOGIN`. |
| `https://<link>/?dev=true` | Login page, also when the demo account is already in. After the login `?dev=true` leaves the address. |
| Đăng xuất | Login page. Loading the page again: the demo account. |

- API: `POST /auth/demo` (public). `DEMO_LOGIN` not set, or the account is missing or locked: 404, and the web shows the login page. Else the same `hg_session` cookie as a login (HttpOnly, 30 days).
- Web: `enter()` in `auth/auth.ts`, used by `LoginGate.tsx`.
- No new account and no database change: `DEMO_LOGIN=admin` uses the account that `pnpm cloud:reset` makes.

## Trade-offs

- Anyone with the link is `admin` of the sample data: can change it, also the accounts, and use Trợ lý AI (up to `ASSISTANT_LIMIT_USD`). `pnpm cloud:reset` puts everything back.
- `DEMO_LOGIN` must **never** be set where real data is.
