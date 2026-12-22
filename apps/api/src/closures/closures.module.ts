import { Module } from '@nestjs/common';
import { SummaryModule } from '../summary/summary.module.js';
import { ClosuresController } from './closures.controller.js';
import { ClosuresService } from './closures.service.js';

@Module({
  imports: [SummaryModule],
  controllers: [ClosuresController],
  providers: [ClosuresService],
})
export class ClosuresModule {}
