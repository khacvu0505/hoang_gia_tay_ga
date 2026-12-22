import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { corsOrigins } from './cors.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useBodyParser('json', { limit: '2mb' }); // POST /ingest/attendance: 5,000 rows are about 0.6 MB
  app.enableCors({ origin: corsOrigins(process.env) });
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
