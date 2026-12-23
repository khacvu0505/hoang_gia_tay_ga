// Looks for new photos at 00:30 and again at 7:00 for late ones (user, 22/12). Lives in the API, so only while the API runs.
import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { dueTimes, vnDay } from '../reports/schedule.js';
import { Drive } from './drive.js';
import { PhotosService } from './photos.service.js';
import { ReadingService } from './reading.service.js';

const TIMES = ['00:30', '07:00'];

@Injectable()
export class PhotosTimer implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('PhotosTimer');
  private timer?: NodeJS.Timeout;
  private done = '';
  constructor(
    private readonly photos: PhotosService,
    private readonly drive: Drive,
    private readonly reading: ReadingService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), 60_000);
    this.timer.unref();
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /** A restart within the hour scans once more, which is harmless: known photos are skipped. */
  async tick(now = Date.now()) {
    const due = this.drive.configured ? dueTimes(TIMES, now, 0).at(-1) : undefined;
    const run = `${vnDay(now)} ${due}`;
    if (!due || run === this.done) return;
    try {
      const { added, problems } = await this.photos.run();
      this.done = run; // after a failure (database away) the next minute tries again
      this.log.log(`${due}: ${added} new photos, ${problems.length} problems`);
      void this.reading.start();
    } catch (e) {
      this.log.error((e as Error).message);
    }
  }
}
