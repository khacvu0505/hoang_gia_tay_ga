import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { AlsoManager, Public, Store } from '../auth/auth.guard.js';
import { IngestService } from '../ingest/ingest.service.js';
import type { RawRecord } from '../ingest/parse.js';
import { KeysService, parseKeyName } from './keys.service.js';
import { SourcesService } from './sources.service.js';

export const MAX_PUSH_ROWS = 5_000;
const MAX_FIELDS = 30;

/** Body { rows: [{ staff_code, branch_code?, punch_time, type }] }. Values become text, like a file; bad values go to the error queue. */
export function parsePush(body: unknown): RawRecord[] {
  const rows = (body as { rows?: unknown } | null | undefined)?.rows;
  if (!Array.isArray(rows) || rows.length === 0) throw new BadRequestException('Send { "rows": [ … ] } with at least one row.');
  if (rows.length > MAX_PUSH_ROWS) throw new BadRequestException(`At most ${MAX_PUSH_ROWS} rows per call.`);
  return rows.map((r: unknown, i) => {
    if (typeof r !== 'object' || r === null || Array.isArray(r)) throw new BadRequestException(`Row ${i + 1} must be an object.`);
    const entries = Object.entries(r);
    if (entries.length > MAX_FIELDS) throw new BadRequestException(`Row ${i + 1} has too many fields.`);
    return Object.fromEntries(
      entries.map(([k, v]: [string, unknown]) => {
        if (v === null) return [k, ''];
        if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') throw new BadRequestException(`Row ${i + 1}: "${k}" must be text.`);
        return [k, String(v)];
      }),
    );
  });
}

/** Kết nối phần mềm: what arrived, and the keys machines use to send. */
@Controller('sources')
export class SourcesController {
  constructor(
    private readonly sources: SourcesService,
    private readonly keys: KeysService,
  ) {}

  @AlsoManager()
  @Get('attendance/days')
  days(@Store() store: number | undefined) {
    return this.sources.attendanceDays(14, store);
  }

  @Get('keys')
  listKeys() {
    return this.keys.list();
  }

  /** Body { name }. Returns the key once. */
  @Post('keys')
  createKey(@Body() body: unknown) {
    return this.keys.create(parseKeyName(body));
  }

  @Delete('keys/:id')
  revokeKey(@Param('id', ParseIntPipe) id: number) {
    return this.keys.revoke(id);
  }
}

/** For machines and other software, not for the web pages. */
@Controller('ingest')
export class PushController {
  constructor(
    private readonly ingest: IngestService,
    private readonly keys: KeysService,
  ) {}

  @Public() // machines have no login; they send a key
  @Post('attendance')
  @HttpCode(200)
  async attendance(@Headers('x-api-key') key: string | undefined, @Body() body: unknown) {
    const sender = await this.keys.check(key);
    return this.ingest.receive(sender, parsePush(body));
  }
}
