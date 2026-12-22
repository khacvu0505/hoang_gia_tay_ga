import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AlsoManager, CurrentUser, Store, storeOf } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import type { UploadKind } from '../generated/prisma/client.js';
import { IngestService, UPLOAD_KINDS } from './ingest.service.js';
import { DEFAULT_MAPPING, FIELDS, type Mapping } from './parse.js';

const MAX_BYTES = 10 * 1024 * 1024;
const NO_FILE = 'Send the file (CSV or .xlsx) in a form field named "file".';

/** A trưởng cửa hàng sees and sends only their store's files. */
@AlsoManager()
@Controller('uploads')
export class IngestController {
  constructor(private readonly ingest: IngestService) {}

  /** Uploaded files, newest first, with punch and error counts. `?kind=attendance` keeps one kind. */
  @Get()
  list(@Store() store: number | undefined, @Query('kind') kind?: string) {
    return this.ingest.list(parseKind(kind), store);
  }

  /** One file: counts, days and branches covered. */
  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number, @Store() store: number | undefined) {
    return this.ingest.detail(id, store);
  }

  /** Stored rows of one file, as uploaded. `?offset=0&limit=50&only=errors`. */
  @Get(':id/rows')
  rows(
    @Param('id', ParseIntPipe) id: number,
    @Store() store: number | undefined,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
    @Query('only') only?: string,
  ) {
    if (only !== undefined && only !== 'errors') throw new BadRequestException('only must be "errors".');
    return this.ingest.rows(id, intIn(offset, 0, 0, 1_000_000, 'offset'), intIn(limit, 50, 1, 200, 'limit'), only === 'errors', store);
  }

  /** multipart/form-data: `file`. Headers + first rows, for picking columns. Saves nothing. */
  @Post('preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  preview(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException(NO_FILE);
    return this.ingest.preview(file.buffer);
  }

  /**
   * multipart/form-data: `file` (CSV or .xlsx), optional `mapping` (JSON, e.g. {"staff_code":"Mã NV", ...}).
   * 201 → summary, 409 → same file already uploaded, 400 → unreadable file or missing columns.
   */
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  upload(@CurrentUser() user: Me, @UploadedFile() file: Express.Multer.File | undefined, @Body('mapping') mappingText?: string) {
    if (!file) throw new BadRequestException(NO_FILE);
    return this.ingest.upload(file.originalname, file.buffer, parseMapping(mappingText), { userId: user.id, store: storeOf(user) });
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
