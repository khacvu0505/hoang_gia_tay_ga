import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { PhotosModule } from '../photos/photos.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { TelegramModule } from '../telegram/telegram.module.js';
import { LogController } from './log.controller.js';
import { LogFilter, LogInterceptor } from './log.http.js';
import { LogReader } from './log.reader.js';
import { LogService } from './log.service.js';

/** Writing, for the whole app. */
@Global()
@Module({
  providers: [LogService, { provide: APP_FILTER, useClass: LogFilter }, { provide: APP_INTERCEPTOR, useClass: LogInterceptor }],
  exports: [LogService],
})
export class LogModule {}

/** The page. Apart from writing, because it asks the photos and Zalo how they are, and those write to the log. */
@Module({ imports: [PhotosModule, ReportsModule, TelegramModule], controllers: [LogController], providers: [LogReader] })
export class LogPageModule {}
