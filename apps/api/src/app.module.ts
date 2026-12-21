import 'dotenv/config';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ClosuresModule } from './closures/closures.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { ErrorsModule } from './errors/errors.module.js';
import { IngestModule } from './ingest/ingest.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RulesModule } from './rules/rules.module.js';
import { SummaryModule } from './summary/summary.module.js';

@Module({
  imports: [PrismaModule, IngestModule, SummaryModule, RulesModule, ClosuresModule, ErrorsModule, DashboardModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
