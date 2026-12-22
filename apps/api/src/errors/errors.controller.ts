import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { AlsoManager, OwnerOnly, Store } from '../auth/auth.guard.js';
import { parseKind } from '../ingest/ingest.controller.js';
import { ErrorsService, parseFixBody, parseIgnoreBody, parseStatus, parseWordBody } from './errors.service.js';

const fileNo = (v?: string) => {
  const id = v ? Number(v) : undefined;
  if (id !== undefined && !(Number.isInteger(id) && id > 0)) throw new BadRequestException('fileId must be a number.');
  return id;
};

/** A trưởng cửa hàng sees and settles only the rows of files their store sent. */
@AlsoManager()
@Controller('errors')
export class ErrorsController {
  constructor(private readonly errors: ErrorsService) {}

  /** ?status=open|fixed|ignored &fileId=1 &kind=attendance &single=1 (only rows without a shared question). Newest file first, at most 1000 rows. */
  @Get()
  list(@Store() store: number | undefined, @Query('status') status?: string, @Query('fileId') fileId?: string, @Query('kind') kind?: string, @Query('single') single?: string) {
    return this.errors.list(parseStatus(status), fileNo(fileId), parseKind(kind), single === '1', store);
  }

  /** Open error rows per kind of file, for the source tabs: { "attendance": 177 }. */
  @Get('counts')
  counts(@Store() store: number | undefined) {
    return this.errors.openCounts(store);
  }

  /** Codes and words nobody knows yet, one line each, and the words already explained. ?fileId=1. */
  @Get('questions')
  questions(@Store() store: number | undefined, @Query('fileId') fileId?: string) {
    return this.errors.questions(fileNo(fileId), store);
  }

  /** Body { word, type: "in" | "out" }: remembered for later files too. */
  @Post('words')
  addWord(@Body() body: unknown, @Store() store: number | undefined) {
    const { word, type } = parseWordBody(body);
    return this.errors.addWord(word, type, store);
  }

  /** Owner only: it changes how every store's files are read. */
  @OwnerOnly()
  @Delete('words/:word')
  removeWord(@Param('word') word: string) {
    return this.errors.removeWord(word);
  }

  /** Body { ids } or { kind: "staff" | "branch" | "word", value }. */
  @Post('ignore')
  ignore(@Body() body: unknown, @Store() store: number | undefined) {
    return this.errors.ignoreMany(parseIgnoreBody(body), store);
  }

  /** Body { status: "ignored" | "open" }. */
  @Patch(':id')
  setStatus(@Param('id', ParseIntPipe) id: number, @Body('status') status: unknown, @Store() store: number | undefined) {
    if (status !== 'ignored' && status !== 'open') throw new BadRequestException('status must be "ignored" or "open".');
    return this.errors.setStatus(id, status, store);
  }

  /** Body { staff_code, branch_code, punch_time: "YYYY-MM-DD HH:mm[:ss]", type: "in" | "out" }. */
  @Post(':id/fix')
  fix(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Store() store: number | undefined) {
    return this.errors.fix(id, parseFixBody(body), store);
  }
}
