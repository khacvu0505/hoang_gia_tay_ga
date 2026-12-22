import { Module } from '@nestjs/common';
import { Drive } from './drive.js';
import { LedgerService } from './ledger.service.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';
import { PhotosTimer } from './photos.timer.js';
import { Reader } from './reader.js';
import { ReadingService } from './reading.service.js';

@Module({
  controllers: [PhotosController],
  providers: [PhotosService, PhotosTimer, Drive, Reader, ReadingService, LedgerService],
})
export class PhotosModule {}
