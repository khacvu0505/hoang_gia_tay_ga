import { Module } from '@nestjs/common';
import { ErrorsModule } from '../errors/errors.module.js';
import { PhotosModule } from '../photos/photos.module.js';
import { SummaryModule } from '../summary/summary.module.js';
import { DayController } from './day.controller.js';
import { DayService } from './day.service.js';
import { IngestController } from './ingest.controller.js';
import { IngestService } from './ingest.service.js';
import { MonthService } from './month.service.js';

@Module({
  imports: [SummaryModule, ErrorsModule, PhotosModule],
  controllers: [IngestController, DayController],
  providers: [IngestService, MonthService, DayService],
  exports: [IngestService],
})
export class IngestModule {}
