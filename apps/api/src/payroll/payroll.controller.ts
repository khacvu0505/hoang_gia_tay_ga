import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AlsoAccountant, CurrentUser, OwnerOnly } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { parseLines, parseMonth, parseRule } from './input.js';
import { PayrollService } from './payroll.service.js';

const MAX_BYTES = 10 * 1024 * 1024;

/** Bảng lương. `month`: YYYY-MM. Pay is for the owner and the kế toán: no other part of the app reads it. */
@AlsoAccountant()
@Controller('payroll')
export class PayrollController {
  constructor(private readonly payroll: PayrollService) {}

  /** multipart/form-data: `file` (.xlsx) and optional `sheet`. Saves nothing; the web sends the lines with PUT :month/lines. */
  @Post('preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  preview(@UploadedFile() file: Express.Multer.File | undefined, @Body('sheet') sheet?: string) {
    if (!file) throw new BadRequestException('Send the file (.xlsx) in a form field named "file".');
    return this.payroll.preview(file.buffer, sheet || undefined);
  }

  @Get(':month')
  book(@Param('month') month: string) {
    return this.payroll.book(parseMonth(month));
  }

  /** Body { lines: [{ staffId, … }] }, see input.ts. */
  @Put(':month/lines')
  saveLines(@Param('month') month: string, @Body() body: unknown) {
    return this.payroll.saveLines(parseMonth(month), parseLines(body));
  }

  /** Body { stdDays, freeOff, factor, lateFine: number | null }. Counts from this month on. */
  @Put(':month/rule')
  saveRule(@Param('month') month: string, @Body() body: unknown) {
    return this.payroll.saveRule(parseMonth(month), parseRule(body));
  }

  /** Chốt lương: keeps the numbers as they are now. 409 with the reason when something is missing. */
  @Post(':month/close')
  @HttpCode(200)
  close(@Param('month') month: string, @CurrentUser() user: Me) {
    return this.payroll.close(parseMonth(month), user.name);
  }

  @OwnerOnly()
  @Delete(':month/close')
  reopen(@Param('month') month: string) {
    return this.payroll.reopen(parseMonth(month));
  }
}
