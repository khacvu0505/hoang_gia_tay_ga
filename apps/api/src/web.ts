// One address for everything on a hosted version (SERVE_WEB=1): this server also gives out the built web pages.
// On our own machines Vite does that, and this stays off. See docs/deploy.md.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/** The same place seen from src/ and from dist/. */
export const WEB_DIR = resolve(import.meta.dirname, '../../web/dist');

export function serveWeb(app: NestExpressApplication, dir = WEB_DIR): void {
  if (!existsSync(join(dir, 'index.html'))) throw new Error(`SERVE_WEB is on, but the web is not built (${dir}). Run: pnpm --filter web build`);
  // The web calls /api/…, as with Vite. The plain paths keep working for machines, Zalo and scripts.
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.url.startsWith('/api/')) req.url = req.url.slice(4);
    next();
  });
  app.useStaticAssets(dir, {
    setHeaders: (res: Response, path: string) => {
      // The names in assets/ change with their content. index.html must be asked for again, or people stay on an old version.
      res.setHeader('Cache-Control', path.startsWith(join(dir, 'assets')) ? 'public, max-age=31536000, immutable' : 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY'); // no other site may show our login inside its own page
    },
  });
}
