import { Module } from '@nestjs/common';
import { SummaryModule } from '../summary/summary.module.js';
import { RulesController } from './rules.controller.js';
import { RulesService } from './rules.service.js';

@Module({
  imports: [SummaryModule],
  controllers: [RulesController],
  providers: [RulesService],
})
export class RulesModule {}
