import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { isDay } from './periods.js';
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

  /** 3 days, 7 days, month, quarter and year up to `date`, each against the one before. */
  @Get('compare')
  compare(@Query('date') date: unknown) {
    if (!isDay(date)) throw new BadRequestException('Ngày không đúng.');
    return this.sales.compare(date);
  }
}
