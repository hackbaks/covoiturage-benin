import { Module } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';
import { MessagingController } from './messaging.controller';
import { MessagingService } from './messaging.service';

@Module({ controllers: [MessagingController], providers: [MessagingService, ChatGateway], exports: [MessagingService] })
export class MessagingModule {}
