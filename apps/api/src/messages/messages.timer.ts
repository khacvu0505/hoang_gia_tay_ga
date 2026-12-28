// The clock behind Marketing. It lives in the API, so messages go out only while the API runs.
import { Injectable, Logger, Optional, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { LogService } from '../log/log.service.js';
import { SendingService } from './sending.service.js';

@Injectable()
export class MessagesTimer implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('MessagesTimer');
  private timer?: NodeJS.Timeout;
  private busy = false;
  constructor(
    private readonly sending: SendingService,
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
      await this.sending.tick();
    } catch (e) {
      this.log.error((e as Error).message);
      this.logs?.problem('job', e, { route: 'Marketing' });
    } finally {
      this.busy = false;
    }
  }
}
