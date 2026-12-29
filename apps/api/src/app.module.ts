import 'dotenv/config';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AssistantModule } from './assistant/assistant.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { ClosuresModule } from './closures/closures.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { ErrorsModule } from './errors/errors.module.js';
import { IngestModule } from './ingest/ingest.module.js';
import { LogModule, LogPageModule } from './log/log.module.js';
import { MessagesModule } from './messages/messages.module.js';
import { PayrollModule } from './payroll/payroll.module.js';
import { PhotosModule } from './photos/photos.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { RulesModule } from './rules/rules.module.js';
import { SalesModule } from './sales/sales.module.js';
import { SourcesModule } from './sources/sources.module.js';
import { SummaryModule } from './summary/summary.module.js';
import { TelegramModule } from './telegram/telegram.module.js';

@Module({
  imports: [PrismaModule, LogModule, AuthModule, IngestModule, SummaryModule, RulesModule, ClosuresModule, ErrorsModule, DashboardModule, CatalogModule, SourcesModule, ReportsModule, PhotosModule, TelegramModule, CustomersModule, SalesModule, PayrollModule, MessagesModule, AssistantModule, LogPageModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
