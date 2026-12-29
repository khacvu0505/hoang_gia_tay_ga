// Has the waiting photos read at 22:00, and again at 7:00 for late ones (user, 29/12). Lives in the API, so only while the API runs.
import { Injectable, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { dueTimes, vnDay } from '../reports/schedule.js';
import { ReadingService } from './reading.service.js';

export const TIMES = ['07:00', '22:00'];

@Injectable()
export class PhotosTimer implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  private done = '';
  constructor(private readonly reading: ReadingService) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => this.tick(), 60_000);
    this.timer.unref();
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /** The server was off at that time: still done when it is back within the hour. Later the photos wait for the next time, or for the button Đọc ngay. */
  tick(now = Date.now()) {
    const due = dueTimes(TIMES, now, 0).at(-1);
    const run = `${vnDay(now)} ${due}`;
    if (!due || run === this.done) return;
    this.done = run;
    void this.reading.start();
  }
}
