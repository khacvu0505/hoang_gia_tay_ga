import { Module } from '@nestjs/common';
import { SummaryModule } from '../summary/summary.module.js';
import { ErrorsController } from './errors.controller.js';
import { ErrorsService } from './errors.service.js';

@Module({
  imports: [SummaryModule],
  controllers: [ErrorsController],
  providers: [ErrorsService],
})
export class ErrorsModule {}
