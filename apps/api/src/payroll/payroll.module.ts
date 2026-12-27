import { Module } from '@nestjs/common';
import { DashboardModule } from '../dashboard/dashboard.module.js';
import { PayrollController } from './payroll.controller.js';
import { PayrollService } from './payroll.service.js';

@Module({
  imports: [DashboardModule],
  controllers: [PayrollController],
  providers: [PayrollService],
})
export class PayrollModule {}
