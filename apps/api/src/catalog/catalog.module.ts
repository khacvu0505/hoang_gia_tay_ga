import { Module } from '@nestjs/common';
import { ErrorsModule } from '../errors/errors.module.js';
import { SummaryModule } from '../summary/summary.module.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';

@Module({
  imports: [SummaryModule, ErrorsModule],
  controllers: [CatalogController],
  providers: [CatalogService],
})
export class CatalogModule {}
