import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { ClosuresService, parseClosureCreate, parseClosureUpdate } from './closures.service.js';

/** Lịch nghỉ chi nhánh. Every write rebuilds the attendance summary for the days it touches. */
@AlsoAccountant()
@Controller('closures')
export class ClosuresController {
  constructor(private readonly closures: ClosuresService) {}

  @Get()
  list() {
    return this.closures.list();
  }

  /** Body { branchIds: number[] | null (null = every branch), dateFrom: "YYYY-MM-DD", dateTo, reason }. */
  @Post()
  create(@Body() body: unknown) {
    return this.closures.create(parseClosureCreate(body));
  }

  /** Body { branchId: number | null, dateFrom, dateTo, reason }. */
  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.closures.update(id, parseClosureUpdate(body));
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.closures.remove(id);
  }
}
