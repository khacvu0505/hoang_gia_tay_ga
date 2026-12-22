import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { AlsoManager, Store } from '../auth/auth.guard.js';
import { parseAlias, parseBranchCreate, parseBranchName, parseStaffCreate, parseStaffUpdate } from './catalog.input.js';
import { CatalogService } from './catalog.service.js';

/** Chi nhánh, nhân sự. Changes that affect attendance rebuild the summary; new codes retry the waiting error rows. */
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @AlsoManager()
  @Get('branches')
  branches(@Store() store: number | undefined) {
    return this.catalog.branches(store);
  }

  /** Body { code, name }. */
  @Post('branches')
  createBranch(@Body() body: unknown) {
    return this.catalog.createBranch(parseBranchCreate(body));
  }

  /** Body { name }. The code cannot change: files refer to it. */
  @Put('branches/:id')
  renameBranch(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.catalog.renameBranch(id, parseBranchName(body));
  }

  @Delete('branches/:id')
  removeBranch(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.removeBranch(id);
  }

  @AlsoManager()
  @Get('staff')
  staff(@Store() store: number | undefined) {
    return this.catalog.staff(store);
  }

  /** Body { code, name, branchId, startDate?, endDate? }. A trưởng cửa hàng adds people to their own store only. */
  @AlsoManager()
  @Post('staff')
  createStaff(@Body() body: unknown, @Store() store: number | undefined) {
    return this.catalog.createStaff(parseStaffCreate(body), store);
  }

  /** Body { name, branchId, moveDate?, startDate?, endDate? }. */
  @Put('staff/:id')
  updateStaff(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.catalog.updateStaff(id, parseStaffUpdate(body));
  }

  @Delete('staff/:id')
  removeStaff(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.removeStaff(id);
  }

  /** Body { kind: "staff" | "branch", code, targetId }. */
  @AlsoManager()
  @Post('aliases')
  addAlias(@Body() body: unknown, @Store() store: number | undefined) {
    return this.catalog.addAlias(parseAlias(body), store);
  }

  @Delete('aliases/:id')
  removeAlias(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.removeAlias(id);
  }
}
