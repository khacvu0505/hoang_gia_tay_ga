import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { parseKind } from '../ingest/ingest.controller.js';
import { ErrorsService, parseFixBody, parseStatus } from './errors.service.js';

@Controller('errors')
export class ErrorsController {
  constructor(private readonly errors: ErrorsService) {}

  /** ?status=open|fixed|ignored &fileId=1 &kind=attendance. Newest file first, at most 1000 rows. */
  @Get()
  list(@Query('status') status?: string, @Query('fileId') fileId?: string, @Query('kind') kind?: string) {
    const id = fileId ? Number(fileId) : undefined;
    if (id !== undefined && !(Number.isInteger(id) && id > 0)) throw new BadRequestException('fileId must be a number.');
    return this.errors.list(parseStatus(status), id, parseKind(kind));
  }

  /** Open error rows per kind of file, for the source tabs: { "attendance": 177 }. */
  @Get('counts')
  counts() {
    return this.errors.openCounts();
  }

  /** Body { status: "ignored" | "open" }. */
  @Patch(':id')
  setStatus(@Param('id', ParseIntPipe) id: number, @Body('status') status: unknown) {
    if (status !== 'ignored' && status !== 'open') throw new BadRequestException('status must be "ignored" or "open".');
    return this.errors.setStatus(id, status);
  }

  /** Body { staff_code, branch_code, punch_time: "YYYY-MM-DD HH:mm[:ss]", type: "in" | "out" }. */
  @Post(':id/fix')
  fix(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.errors.fix(id, parseFixBody(body));
  }
}
