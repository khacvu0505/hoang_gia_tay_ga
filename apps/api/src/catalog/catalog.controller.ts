import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { parseAlias, parseBranchCreate, parseBranchName, parseStaffCreate, parseStaffUpdate } from './catalog.input.js';
import { CatalogService } from './catalog.service.js';

/** Chi nhánh, nhân sự. Changes that affect attendance rebuild the summary; new codes retry the waiting error rows. */
@AlsoAccountant()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('branches')
  branches() {
    return this.catalog.branches();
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

  @Get('staff')
  staff() {
    return this.catalog.staff();
  }

  /** Body { code, name, branchId, startDate?, endDate? }. */
  @Post('staff')
  createStaff(@Body() body: unknown) {
    return this.catalog.createStaff(parseStaffCreate(body));
  }

  /** Body { name, branchId, moveDate?, startDate?, endDate? }. */
  @Put('staff/:id')
  updateStaff(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.catalog.updateStaff(id, parseStaffUpdate(body));
  }

  /** Huỷ lịch chuyển chi nhánh, before its day. */
  @Delete('staff/:id/move')
  cancelMove(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.cancelMove(id);
  }

  @Delete('staff/:id')
  removeStaff(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.removeStaff(id);
  }

  /** Body { kind: "staff" | "branch", code, targetId }. */
  @Post('aliases')
  addAlias(@Body() body: unknown) {
    return this.catalog.addAlias(parseAlias(body));
  }

  @Delete('aliases/:id')
  removeAlias(@Param('id', ParseIntPipe) id: number) {
    return this.catalog.removeAlias(id);
  }
}
