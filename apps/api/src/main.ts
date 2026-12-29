import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { corsOrigins } from './cors.js';
import { TelegramListener } from './telegram/telegram.listener.js';
import { serveWeb } from './web.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useBodyParser('json', { limit: '2mb' }); // POST /ingest/attendance: 5,000 rows are about 0.6 MB
  app.enableCors({ origin: corsOrigins(process.env) });
  if (process.env.SERVE_WEB === '1') serveWeb(app);
  await app.listen(process.env.PORT ?? 3100);
  app.get(TelegramListener).start();
}
await bootstrap();
