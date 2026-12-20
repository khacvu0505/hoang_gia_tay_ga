import { Body, Controller, Get, Post } from '@nestjs/common';
import { checkRange, SummaryService } from './summary.service.js';

@Controller('summary')
export class SummaryController {
  constructor(private readonly summary: SummaryService) {}

  /** First and last date that has punches: { from, to } or null. */
  @Get('range')
  range() {
    return this.summary.dataRange();
  }

  /**
   * The "Recalculate" button. Body { from?, to? } (YYYY-MM-DD). Both given → exactly that range.
   * Otherwise → every date that has data. Returns { from, to, staffDays, branchDays } or null (no data yet).
   */
  @Post('rebuild')
  rebuild(@Body() body: { from?: unknown; to?: unknown } = {}) {
    const { from, to } = body ?? {};
    if (typeof from === 'string' && typeof to === 'string') {
      checkRange(from, to);
      return this.summary.rebuild(from, to);
    }
    return this.summary.rebuildData();
  }
}
