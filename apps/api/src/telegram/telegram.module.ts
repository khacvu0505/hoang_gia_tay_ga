import { Module } from '@nestjs/common';
import { PhotosModule } from '../photos/photos.module.js';
import { TelegramBot } from './telegram.js';
import { TelegramListener } from './telegram.listener.js';
import { TelegramService } from './telegram.service.js';

@Module({ imports: [PhotosModule], providers: [TelegramBot, TelegramService, TelegramListener] })
export class TelegramModule {}
