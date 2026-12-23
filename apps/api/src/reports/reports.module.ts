import { Module } from '@nestjs/common';
import { DashboardModule } from '../dashboard/dashboard.module.js';
import { ErrorsModule } from '../errors/errors.module.js';
import { ReportsController, ZaloWebhookController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
import { ReportsTimer } from './reports.timer.js';
import { ZaloBot } from './zalo.js';

@Module({
  imports: [DashboardModule, ErrorsModule],
  controllers: [ReportsController, ZaloWebhookController],
  providers: [ReportsService, ReportsTimer, ZaloBot],
})
export class ReportsModule {}
