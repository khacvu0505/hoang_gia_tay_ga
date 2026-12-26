import { Body, Controller, Delete, Param, ParseIntPipe, Put } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { DayService, parseDay } from './day.service.js';

/** One day of one person, from the list of days (GET /staff/:id/days). `date`: YYYY-MM-DD. */
@AlsoAccountant()
@Controller('staff')
export class DayController {
  constructor(private readonly days: DayService) {}

  /** Body { kind: "full" | "half" | "off" | "absent", branchId, at: "HH:MM" | null }. */
  @Put(':id/days/:date')
  save(@Param('id', ParseIntPipe) id: number, @Param('date') date: string, @Body() body: unknown) {
    return this.days.save(id, date, parseDay(body));
  }

  @Delete(':id/days/:date')
  undo(@Param('id', ParseIntPipe) id: number, @Param('date') date: string) {
    return this.days.save(id, date, null);
  }
}
