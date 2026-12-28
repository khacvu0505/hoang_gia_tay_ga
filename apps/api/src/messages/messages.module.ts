import { Module } from '@nestjs/common';
import { MessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';
import { MessagesTimer } from './messages.timer.js';
import { Sender, TrialSender } from './sender.js';
import { SendingService } from './sending.service.js';

@Module({ controllers: [MessagesController], providers: [MessagesService, SendingService, MessagesTimer, { provide: Sender, useClass: TrialSender }] })
export class MessagesModule {}
