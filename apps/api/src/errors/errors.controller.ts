import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { parseKind } from '../ingest/ingest.controller.js';
import { ErrorsService, parseFixBody, parseIgnoreBody, parseStatus, parseWordBody } from './errors.service.js';

const fileNo = (v?: string) => {
  const id = v ? Number(v) : undefined;
  if (id !== undefined && !(Number.isInteger(id) && id > 0)) throw new BadRequestException('fileId must be a number.');
  return id;
};

/** Rows of the files that need an answer, of every branch. */
@AlsoAccountant()
@Controller('errors')
export class ErrorsController {
  constructor(private readonly errors: ErrorsService) {}

  /** ?status=open|fixed|ignored &fileId=1 &kind=attendance &single=1 (only rows without a shared question). Newest file first, at most 1000 rows. */
  @Get()
  list(@Query('status') status?: string, @Query('fileId') fileId?: string, @Query('kind') kind?: string, @Query('single') single?: string) {
    return this.errors.list(parseStatus(status), fileNo(fileId), parseKind(kind), single === '1');
  }

  /** `answers`: for the number in the menu. `rows`: the waiting rows behind them, of all files. { answers: 38, rows: 165 }. */
  @Get('counts')
  async counts() {
    const [answers, open] = await Promise.all([this.errors.answers(), this.errors.openCounts()]);
    return { answers, rows: open.attendance };
  }

  /** Codes and words nobody knows yet, one line each, and the words already explained. ?fileId=1. */
  @Get('questions')
  questions(@Query('fileId') fileId?: string) {
    return this.errors.questions(fileNo(fileId));
  }

  /** Body { word, type: "in" | "out" }: remembered for later files too. */
  @Post('words')
  addWord(@Body() body: unknown) {
    const { word, type } = parseWordBody(body);
    return this.errors.addWord(word, type);
  }

  /** Changes how the files of every store are read from now on. */
  @Delete('words/:word')
  removeWord(@Param('word') word: string) {
    return this.errors.removeWord(word);
  }

  /** Body { ids } or { kind: "staff" | "branch" | "word", value }. */
  @Post('ignore')
  ignore(@Body() body: unknown) {
    return this.errors.ignoreMany(parseIgnoreBody(body));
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
