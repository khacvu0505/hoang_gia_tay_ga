// Looks for new photos and has them read at 22:00, and again at 7:00 for late ones (user, 29/12). Lives in the API, so only while the API runs.
import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown, Optional } from '@nestjs/common';
import { dueTimes } from '../reports/schedule.js';
import { LogService } from '../log/log.service.js';
import { Drive } from './drive.js';
import { PhotosService } from './photos.service.js';
import { ReadingService } from './reading.service.js';
import { lastSlot } from './scans.js';

@Injectable()
export class PhotosTimer implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('PhotosTimer');
  private timer?: NodeJS.Timeout;
  private done = '';
  /** A scan can take longer than a minute, with the wait before its second try. */
  private busy = false;
  constructor(
    private readonly photos: PhotosService,
    private readonly drive: Drive,
    private readonly reading: ReadingService,
    @Optional() private readonly logs?: LogService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), 60_000);
    this.timer.unref();
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /** The server was off at the planned time: it scans once as soon as it is back. The history says whether that was done already. */
  async tick(now = Date.now()) {
    const due = lastSlot(now);
    const run = String(due?.at.getTime());
    if (!due || run === this.done || this.busy) return;
    this.busy = true;
    try {
      if (!this.drive.configured) {
        this.done = run;
        // Photos from Telegram wait for this moment, and some uploaded by hand may still wait for the AI. There is no history then, so only within the hour, or every restart would start it.
        if (dueTimes([due.time], now, 0).length) void this.reading.start();
        return;
      }
      if (!(await this.photos.ranSince(due.at))) {
        const { id, added, problems } = await this.photos.run(due.time);
        this.log.log(`${due.time}: ${added} new photos, ${problems.length} problems`);
        void this.reading.start().then(() => this.photos.noteReading(id, this.reading.state().problem));
      }
      this.done = run; // after a failure (database away) the next minute tries again
    } catch (e) {
      this.log.error((e as Error).message);
      this.logs?.problem('job', e, { route: 'Quét ảnh' });
    } finally {
      this.busy = false;
    }
  }
}
