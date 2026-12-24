import { BadRequestException, Body, Controller, Get, Headers, HttpCode, HttpException, Param, Post, Query } from '@nestjs/common';
import { AlsoAccountant, CurrentUser } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { LogReader, parseFilter } from './log.reader.js';
import { LogService } from './log.service.js';

const MAX_REPORTS = 20; // from one person in an hour

/** Nhật ký hệ thống, for the developer. Owner only (the default for every route). */
@Controller('log')
export class LogController {
  private readonly sent = new Map<number, { from: number; n: number }>();
  constructor(
    private readonly reader: LogReader,
    private readonly logs: LogService,
  ) {}

  @Get('status')
  status() {
    return this.reader.status();
  }

  /** ?who=cn01 &day=2026-12-24 */
  @Get('problems')
  problems(@Query('who') who: unknown, @Query('day') day: unknown) {
    return this.reader.problems(parseFilter(who, day));
  }

  @Get('problems/:code')
  problem(@Param('code') code: string) {
    return this.reader.problem(code);
  }

  /** As above, and ?before=<id> for the older ones. */
  @Get('actions')
  actions(@Query('who') who: unknown, @Query('day') day: unknown, @Query('before') before?: string) {
    const id = before === undefined ? undefined : Number(before);
    if (id !== undefined && !(Number.isInteger(id) && id > 0)) throw new BadRequestException('before must be a number.');
    return this.reader.actions(parseFilter(who, day), id);
  }

  /** A page crashed in somebody's browser. Body { text, stack, page }. Answers with the code to pass on. */
  @AlsoAccountant()
  @Post('browser')
  @HttpCode(200)
  browser(@CurrentUser() me: Me, @Body() body: unknown, @Headers('user-agent') agent = '') {
    const { text, stack, page } = (body ?? {}) as Record<string, unknown>;
    if (typeof text !== 'string' || !text) throw new BadRequestException('text is missing.');
    const now = Date.now();
    const s = this.sent.get(me.id);
    if (s && now - s.from < 3_600_000) {
      if (++s.n > MAX_REPORTS) throw new HttpException('Đã nhận đủ báo lỗi.', 429);
    } else this.sent.set(me.id, { from: now, n: 1 });
    const name = typeof page === 'string' && /^[a-z-]{1,20}$/.test(page) ? page : null;
    return { code: this.logs.browser(text, typeof stack === 'string' ? stack : '', agent, { route: 'Trình duyệt', page: name, user: me }) };
  }
}
