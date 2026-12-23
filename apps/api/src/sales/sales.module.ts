import { Module } from '@nestjs/common';
import { BranchSalesService } from './branch.service.js';
import { SalesController } from './sales.controller.js';
import { SalesService } from './sales.service.js';

@Module({ controllers: [SalesController], providers: [SalesService, BranchSalesService], exports: [SalesService] })
export class SalesModule {}
