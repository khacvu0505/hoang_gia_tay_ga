import { Module } from '@nestjs/common';
import { DashboardModule } from '../dashboard/dashboard.module.js';
import { SalesModule } from '../sales/sales.module.js';
import { ReportsController, ZaloWebhookController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
import { ReportsTimer } from './reports.timer.js';
import { ZaloBot } from './zalo.js';

@Module({
  imports: [DashboardModule, SalesModule],
  controllers: [ReportsController, ZaloWebhookController],
  providers: [ReportsService, ReportsTimer, ZaloBot],
  exports: [ReportsService],
})
export class ReportsModule {}
