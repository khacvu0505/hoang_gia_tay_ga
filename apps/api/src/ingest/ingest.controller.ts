import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AlsoAccountant, CurrentUser } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { fileName } from '../file-name.js';
import { Drive } from '../photos/drive.js';
import type { UploadKind } from '../generated/prisma/client.js';
import { IngestService, UPLOAD_KINDS } from './ingest.service.js';
import { readLink } from './link.js';
import { parseAnswers, parseMonth } from './month.answers.js';
import { MonthService } from './month.service.js';
import { DEFAULT_MAPPING, FIELDS, type Mapping } from './parse.js';

const MAX_BYTES = 10 * 1024 * 1024;
const NO_FILE = 'Send the file (CSV or .xlsx) in a form field named "file".';

/** Attendance files, of every branch. */
@AlsoAccountant()
@Controller('uploads')
export class IngestController {
  constructor(
    private readonly ingest: IngestService,
    private readonly month: MonthService,
    private readonly drive: Drive,
  ) {}

  /** Uploaded files, newest first, with punch and error counts. `?kind=attendance` keeps one kind. */
  @Get()
  list(@Query('kind') kind?: string) {
    return this.ingest.list(parseKind(kind));
  }

  /** Can a Google link be pasted here? `account` is the email to share the sheet with; null = no usable key. */
  @Get('from-link')
  async linkAccount() {
    return { account: await this.drive.account().catch(() => null) };
  }

  /** Body { link }: a Google Sheets or Drive link. Gives the file back and saves nothing; the web goes on as if it was chosen. */
  @Post('from-link')
  @HttpCode(200)
  fromLink(@Body() body: unknown) {
    return readLink(this.drive, body, MAX_BYTES);
  }

  /** One file: counts, days and branches covered. */
  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.ingest.detail(id);
  }

  /** Stored rows of one file, as uploaded. `?offset=0&limit=50&only=errors`. */
  @Get(':id/rows')
  rows(
    @Param('id', ParseIntPipe) id: number,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
    @Query('only') only?: string,
  ) {
    if (only !== undefined && only !== 'errors') throw new BadRequestException('only must be "errors".');
    return this.ingest.rows(id, intIn(offset, 0, 0, 1_000_000, 'offset'), intIn(limit, 50, 1, 200, 'limit'), only === 'errors');
  }

  /**
   * multipart/form-data: `file`, and for a bảng công tháng optional `sheet` and `month` (YYYY-MM). Saves nothing.
   * kind "month": the grid as read. kind "punches": headers + first rows, for picking columns.
   */
  @Post('preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  async preview(@UploadedFile() file: Express.Multer.File | undefined, @Body('sheet') sheet?: string, @Body('month') month?: string) {
    if (!file) throw new BadRequestException(NO_FILE);
    return (await this.month.preview(file.buffer, sheet || undefined, parseMonth(month))) ?? { kind: 'punches' as const, ...(await this.ingest.preview(file.buffer)) };
  }

  /** multipart/form-data: `file` and `answers` (JSON, see month.answers.ts). 409 `month_differs` → show the days, then send again with `choices`, and `replace` when the month is there. */
  @Post('month')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  saveMonth(@CurrentUser() user: Me, @UploadedFile() file: Express.Multer.File | undefined, @Body('answers') answers?: string) {
    if (!file) throw new BadRequestException(NO_FILE);
    return this.month.save(fileName(file), file.buffer, parseAnswers(answers), { userId: user.id });
  }

  /**
   * multipart/form-data: `file` (CSV or .xlsx), optional `mapping` (JSON, e.g. {"staff_code":"Mã NV", ...}).
   * 201 → summary, 409 → same file already uploaded, 400 → unreadable file or missing columns.
   */
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  upload(@CurrentUser() user: Me, @UploadedFile() file: Express.Multer.File | undefined, @Body('mapping') mappingText?: string) {
    if (!file) throw new BadRequestException(NO_FILE);
    return this.ingest.upload(fileName(file), file.buffer, parseMapping(mappingText), { userId: user.id });
  }
}

export function parseMapping(text: string | undefined): Mapping {
  if (!text) return DEFAULT_MAPPING;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BadRequestException('mapping must be JSON.');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new BadRequestException('mapping must be an object.');
  const obj = raw as Record<string, unknown>;
  const out = {} as Mapping;
  for (const f of FIELDS) {
    const v = obj[f];
    if (v !== undefined && v !== null && typeof v !== 'string') throw new BadRequestException(`mapping.${f} must be text.`);
    out[f] = v ? v : undefined;
  }
  return out;
}

export function parseKind(kind: string | undefined): UploadKind | undefined {
  if (kind === undefined || kind === '') return undefined;
  if (!(UPLOAD_KINDS as readonly string[]).includes(kind)) {
    throw new BadRequestException(`kind must be one of: ${UPLOAD_KINDS.join(', ')}.`);
  }
  return kind as UploadKind;
}

function intIn(text: string | undefined, fallback: number, min: number, max: number, name: string): number {
  if (text === undefined || text === '') return fallback;
  const n = Number(text);
  if (!Number.isInteger(n) || n < min || n > max) throw new BadRequestException(`${name} must be a whole number from ${min} to ${max}.`);
  return n;
}
