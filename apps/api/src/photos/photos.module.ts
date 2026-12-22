import { Module } from '@nestjs/common';
import { Drive } from './drive.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';
import { PhotosTimer } from './photos.timer.js';

@Module({
  controllers: [PhotosController],
  providers: [PhotosService, PhotosTimer, Drive],
})
export class PhotosModule {}
