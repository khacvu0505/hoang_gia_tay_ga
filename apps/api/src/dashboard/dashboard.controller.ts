import { BadRequestException, Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { checkDate, DashboardService } from './dashboard.service.js';

const optId = (v: string | undefined, name: string) => {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new BadRequestException(`${name} must be a number.`);
  return n;
};

/** Read-only. Dates are YYYY-MM-DD (Vietnam). */
@AlsoAccountant()
@Controller()
export class DashboardController {
  constructor(private readonly dash: DashboardService) {}

  @Get('branches')
  branches() {
    return this.dash.branches();
  }

  @Get('dashboard/meta')
  meta() {
    return this.dash.meta();
  }

  @Get('dashboard/days')
  days(@Query('from') from: string, @Query('to') to: string, @Query('branchId') branchId?: string, @Query('brand') brand?: string) {
    return this.dash.days(checkDate(from, 'from'), checkDate(to, 'to'), optId(branchId, 'branchId'), typeof brand === 'string' ? brand : undefined);
  }

  @Get('dashboard/branches')
  branchDay(@Query('date') date: string) {
    return this.dash.branchDay(checkDate(date));
  }

  @Get('dashboard/people')
  people(@Query('date') date: string, @Query('branchId') branchId?: string, @Query('status') status?: string) {
    return this.dash.people(checkDate(date), optId(branchId, 'branchId'), status || undefined);
  }

  /** `month`: YYYY-MM. */
  @Get('dashboard/month')
  month(@Query('month') month: string, @Query('branchId') branchId?: string) {
    if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException('month must be YYYY-MM.');
    return this.dash.month(month, optId(branchId, 'branchId'));
  }

  @Get('dashboard/top-late')
  topLate(@Query('from') from: string, @Query('to') to: string, @Query('limit') limit?: string, @Query('brand') brand?: string) {
    return this.dash.topLate(checkDate(from, 'from'), checkDate(to, 'to'), limit ? Number(limit) : 5, undefined, typeof brand === 'string' ? brand : undefined);
  }

  @Get('search')
  search(@Query('q') q = '') {
    if (q.length > 100) throw new BadRequestException('q is too long.');
    return this.dash.search(q);
  }

  @Get('staff/:id/days')
  staffDays(@Param('id', ParseIntPipe) id: number, @Query('from') from: string, @Query('to') to: string) {
    return this.dash.staffDays(id, checkDate(from, 'from'), checkDate(to, 'to'));
  }
}
