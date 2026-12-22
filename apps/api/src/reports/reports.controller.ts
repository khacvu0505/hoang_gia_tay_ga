import { timingSafeEqual } from 'node:crypto';
import { Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { Public } from '../auth/auth.guard.js';
import { ReportsService } from './reports.service.js';
import { parseSettings } from './schedule.js';
import { readMessage } from './zalo.js';

/** Thông báo. Owner only (the default for every route). */
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('settings')
  settings() {
    return this.reports.overview();
  }

  /** Body { enabled, times: ["08:30", "18:00"] }. */
  @Put('settings')
  save(@Body() body: unknown) {
    return this.reports.save(parseSettings(body));
  }

  /** A 6-digit code the new receiver sends to the bot. */
  @Post('receivers/code')
  @HttpCode(200)
  code() {
    return this.reports.newCode();
  }

  @Delete('receivers/:id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.reports.removeReceiver(id);
  }

  @Post('test')
  @HttpCode(200)
  test() {
    return this.reports.test();
  }
}

@Controller('zalo')
export class ZaloWebhookController {
  constructor(private readonly reports: ReportsService) {}

  /** Called by Zalo when somebody writes to the bot. Checked by the secret given to setWebhook, not by a login. */
  @Public()
  @Post('webhook')
  @HttpCode(200)
  async webhook(@Headers('x-bot-api-secret-token') given: string | undefined, @Body() body: unknown) {
    const secret = process.env.ZALO_WEBHOOK_SECRET;
    if (!secret) throw new NotFoundException();
    const [a, b] = [Buffer.from(given ?? ''), Buffer.from(secret)];
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new ForbiddenException();
    const msg = readMessage(body);
    if (msg) await this.reports.onMessage(msg);
    return { ok: true };
  }
}
