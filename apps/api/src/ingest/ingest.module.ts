import { Module } from '@nestjs/common';
import { ErrorsModule } from '../errors/errors.module.js';
import { SummaryModule } from '../summary/summary.module.js';
import { IngestController } from './ingest.controller.js';
import { IngestService } from './ingest.service.js';
import { MonthService } from './month.service.js';

@Module({
  imports: [SummaryModule, ErrorsModule],
  controllers: [IngestController],
  providers: [IngestService, MonthService],
  exports: [IngestService],
})
export class IngestModule {}
