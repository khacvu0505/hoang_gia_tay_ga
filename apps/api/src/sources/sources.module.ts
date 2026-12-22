import { Module } from '@nestjs/common';
import { IngestModule } from '../ingest/ingest.module.js';
import { KeysService } from './keys.service.js';
import { PushController, SourcesController } from './sources.controller.js';
import { SourcesService } from './sources.service.js';

@Module({
  imports: [IngestModule],
  controllers: [SourcesController, PushController],
  providers: [SourcesService, KeysService],
})
export class SourcesModule {}
