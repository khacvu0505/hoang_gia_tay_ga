// Asks Telegram for news all the time, and looks every half minute for photos that still have to be downloaded.
// Started by main.ts only, not by Nest: tests start the whole app with the real .env, and whoever asks Telegram first gets the photos.
import { Injectable, Logger, Optional, type OnApplicationShutdown } from '@nestjs/common';
import { LogService } from '../log/log.service.js';
import { TelegramBot, TelegramError } from './telegram.js';
import { QUIET_MS, TelegramService } from './telegram.service.js';

const CLOCK_MS = 30_000;
const AFTER_ERROR_MS = 15_000;
const CHECK_MS = 6 * 3_600_000;
/** The connection is often gone for a moment. Only after this long people are told. */
const TELL_AFTER_MS = 10 * 60_000;

@Injectable()
export class TelegramListener implements OnApplicationShutdown {
  private readonly log = new Logger('Telegram');
  private clock?: NodeJS.Timeout;
  private checks?: NodeJS.Timeout;
  private soon?: NodeJS.Timeout;
  private down: { since: number; why: string } | null = null;
  private stopped = false;
  private busy = false;
  private again = false;
  constructor(
    private readonly bot: TelegramBot,
    private readonly telegram: TelegramService,
    @Optional() private readonly logs?: LogService,
  ) {}

  start() {
    if (!this.bot.configured) return;
    this.clock = setInterval(() => void this.work(), CLOCK_MS);
    this.clock.unref();
    this.checks = setInterval(() => void this.check(), CHECK_MS);
    this.checks.unref();
    void this.work(); // what was not finished before a restart
    void this.check();
    void this.listen();
  }
  onApplicationShutdown() {
    this.stopped = true;
    clearInterval(this.clock);
    clearInterval(this.checks);
    clearTimeout(this.soon);
  }
  /** Why no photos come in, when that has lasted. null = nothing wrong. */
  trouble(now = Date.now()): string | null {
    return this.down && now - this.down.since >= TELL_AFTER_MS ? this.down.why : null;
  }

  private check() {
    return this.telegram.check().catch((e: unknown) => this.problem(e));
  }

  /** Replaced in tests. */
  pause = (ms: number) => new Promise<void>((done) => void setTimeout(done, ms).unref());

  async listen() {
    let offset = 0;
    while (!this.stopped) {
      try {
        for (const u of await this.bot.updates(offset)) {
          if (await this.telegram.accept(u)) this.workSoon();
          // Only now: if the database was away, the same news comes again.
          offset = (u as { update_id: number }).update_id + 1;
        }
        this.down = null;
      } catch (e) {
        this.down = { since: this.down?.since ?? Date.now(), why: e instanceof TelegramError ? e.message : 'Hệ thống gặp lỗi.' };
        this.problem(e);
        await this.pause(AFTER_ERROR_MS);
      }
    }
  }

  private workSoon() {
    clearTimeout(this.soon);
    this.soon = setTimeout(() => void this.work(), QUIET_MS);
  }

  /** One at a time. Asked while busy = once more after it. */
  async work() {
    if (this.busy) {
      this.again = true;
      return;
    }
    this.busy = true;
    try {
      do {
        this.again = false;
        await this.telegram.tick();
      } while (this.again && !this.stopped);
    } catch (e) {
      this.problem(e);
    } finally {
      this.busy = false;
    }
  }

  private problem(e: unknown) {
    this.log.error((e as Error).message);
    this.logs?.problem('job', e, { route: 'Nhận ảnh Telegram' });
  }
}
