// The clock behind Thông báo. It lives in the API, so messages go out only while the API runs.
import { Injectable, Logger, Optional, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { LogService } from '../log/log.service.js';
import { ReportsService } from './reports.service.js';

@Injectable()
export class ReportsTimer implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('ReportsTimer');
  private timer?: NodeJS.Timeout;
  private busy = false;
  constructor(
    private readonly reports: ReportsService,
    @Optional() private readonly logs?: LogService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.run(), 30_000);
    this.timer.unref();
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  private async run() {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.reports.tick();
    } catch (e) {
      this.log.error((e as Error).message);
      this.logs?.problem('job', e, { route: 'Gửi Zalo' });
    } finally {
      this.busy = false;
    }
  }
}
