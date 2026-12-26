import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { BranchSalesService, parseBills, parseMonth, parseRange } from './branch.service.js';
import { isDay } from './periods.js';
import { SalesService } from './sales.service.js';

/** Kinh doanh, Tổng quan and Chỉ tiêu KPI all take their numbers from here. */
@AlsoAccountant()
@Controller('sales')
export class SalesController {
  constructor(
    private readonly sales: SalesService,
    private readonly branches: BranchSalesService,
  ) {}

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

  /** ?month=YYYY-MM, else the newest one: day by day, against the month before and the same month last year. ?from=&to= any days, against as many days before and the same days last year. */
  @Get('branch/:code')
  branch(@Param('code') code: string, @Query() { month, from, to }: Record<string, unknown>) {
    const range = parseRange(from, to);
    return range ? this.branches.range(code, range) : this.branches.month(code, parseMonth(month));
  }

  /** The last 12 months, each next to the same month a year before. */
  @Get('branch/:code/months')
  months(@Param('code') code: string) {
    return this.branches.months(code);
  }

  /** ?month=, ?date= or ?from=&to= · ?q= number, plate or phone · ?page= · ?all=1 for the Excel file. */
  @Get('branch/:code/bills')
  bills(@Param('code') code: string, @Query() query: Record<string, unknown>) {
    return this.branches.bills(code, parseBills(query));
  }
}
