import { Controller, Get } from '@nestjs/common';
import { SalesService } from './sales.service.js';

/** Kinh doanh, Tổng quan and Chỉ tiêu KPI all take their numbers from here. Owner only. */
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  /** The month of the newest complete day: one row per branch and day that has a sổ thu page. */
  @Get('days')
  days() {
    return this.sales.days();
  }
}
