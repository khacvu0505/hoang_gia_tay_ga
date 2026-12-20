// Which web pages may call the API from a browser.
// WEB_ORIGIN: comma-separated exact origins (default: the local Vite server).
// WEB_ORIGIN_PATTERN: optional regex for origins that change, e.g. Vercel preview links
//   ^https://hoanggia-[a-z0-9-]+\.vercel\.app$
export function corsOrigins(env: { WEB_ORIGIN?: string; WEB_ORIGIN_PATTERN?: string }): (string | RegExp)[] {
  const exact = (env.WEB_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const pattern = env.WEB_ORIGIN_PATTERN?.trim();
  return pattern ? [...exact, new RegExp(pattern)] : exact;
}
