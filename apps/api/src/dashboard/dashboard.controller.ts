import { BadRequestException, Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { AlsoManager, Store } from '../auth/auth.guard.js';
import { checkDate, DashboardService } from './dashboard.service.js';

const optId = (v: string | undefined, name: string) => {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new BadRequestException(`${name} must be a number.`);
  return n;
};

/** Read-only. Dates are YYYY-MM-DD (Vietnam). */
/** A trưởng cửa hàng gets the numbers of their own store, whatever branch the request names. */
@AlsoManager()
@Controller()
export class DashboardController {
  constructor(private readonly dash: DashboardService) {}

  @Get('branches')
  branches(@Store() store: number | undefined) {
    return this.dash.branches(store);
  }

  @Get('dashboard/meta')
  meta() {
    return this.dash.meta();
  }

  @Get('dashboard/days')
  days(@Store() store: number | undefined, @Query('from') from: string, @Query('to') to: string, @Query('branchId') branchId?: string, @Query('brand') brand?: string) {
    return this.dash.days(checkDate(from, 'from'), checkDate(to, 'to'), store ?? optId(branchId, 'branchId'), typeof brand === 'string' ? brand : undefined);
  }

  @Get('dashboard/branches')
  branchDay(@Store() store: number | undefined, @Query('date') date: string) {
    return this.dash.branchDay(checkDate(date), store);
  }

  @Get('dashboard/people')
  people(@Store() store: number | undefined, @Query('date') date: string, @Query('branchId') branchId?: string, @Query('status') status?: string) {
    return this.dash.people(checkDate(date), store ?? optId(branchId, 'branchId'), status || undefined);
  }

  @Get('dashboard/top-late')
  topLate(@Store() store: number | undefined, @Query('from') from: string, @Query('to') to: string, @Query('limit') limit?: string, @Query('brand') brand?: string) {
    return this.dash.topLate(checkDate(from, 'from'), checkDate(to, 'to'), limit ? Number(limit) : 5, store, typeof brand === 'string' ? brand : undefined);
  }

  @Get('search')
  search(@Store() store: number | undefined, @Query('q') q = '') {
    if (q.length > 100) throw new BadRequestException('q is too long.');
    return this.dash.search(q, store);
  }

  @Get('staff/:id/days')
  staffDays(@Store() store: number | undefined, @Param('id', ParseIntPipe) id: number, @Query('from') from: string, @Query('to') to: string) {
    return this.dash.staffDays(id, checkDate(from, 'from'), checkDate(to, 'to'), store);
  }
}
