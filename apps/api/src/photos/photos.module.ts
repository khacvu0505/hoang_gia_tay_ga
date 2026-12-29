import { Module } from '@nestjs/common';
import { Drive } from './drive.js';
import { KindService } from './kind.service.js';
import { LedgerService } from './ledger.service.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';
import { PhotosTimer } from './photos.timer.js';
import { Reader } from './reader.js';
import { ReadingService } from './reading.service.js';
import { ReviewController } from './review.controller.js';
import { ReviewService } from './review.service.js';
import { PhotoUploadController } from './upload.controller.js';
import { PhotoUploadService } from './upload.service.js';

@Module({
  controllers: [PhotosController, PhotoUploadController, ReviewController],
  providers: [PhotosService, PhotosTimer, Drive, Reader, ReadingService, LedgerService, KindService, ReviewService, PhotoUploadService],
  exports: [Drive, PhotosService, PhotoUploadService, ReadingService],
})
export class PhotosModule {}
