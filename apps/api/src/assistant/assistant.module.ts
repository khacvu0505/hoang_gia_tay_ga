import { Module } from '@nestjs/common';
import { DashboardModule } from '../dashboard/dashboard.module.js';
import { ErrorsModule } from '../errors/errors.module.js';
import { SalesModule } from '../sales/sales.module.js';
import { Ai } from './ai.js';
import { AssistantController } from './assistant.controller.js';
import { AssistantService } from './assistant.service.js';
import { Facts } from './facts.js';

@Module({ imports: [SalesModule, DashboardModule, ErrorsModule], controllers: [AssistantController], providers: [Ai, Facts, AssistantService] })
export class AssistantModule {}
