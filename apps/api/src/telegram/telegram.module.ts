import { Module } from '@nestjs/common';
import { PhotosModule } from '../photos/photos.module.js';
import { TelegramController } from './telegram.controller.js';
import { TelegramGroups } from './telegram.groups.js';
import { TelegramBot } from './telegram.js';
import { TelegramListener } from './telegram.listener.js';
import { TelegramService } from './telegram.service.js';

@Module({ imports: [PhotosModule], controllers: [TelegramController], providers: [TelegramBot, TelegramService, TelegramListener, TelegramGroups], exports: [TelegramGroups] })
export class TelegramModule {}
