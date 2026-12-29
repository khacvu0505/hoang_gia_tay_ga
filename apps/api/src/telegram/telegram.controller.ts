import { Body, Controller, Get, Param, ParseIntPipe, Put } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { ReadingService } from '../photos/reading.service.js';
import { parseBranch, TelegramGroups } from './telegram.groups.js';

/** Nhóm Telegram on Kết nối phần mềm. Owner only, except the warning. */
@Controller('telegram')
export class TelegramController {
  constructor(
    private readonly groups: TelegramGroups,
    private readonly reading: ReadingService,
  ) {}

  @Get('groups')
  overview() {
    return this.groups.overview();
  }

  /** Body { branchId }: null takes the branch away. */
  @Put('groups/:id')
  link(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.groups.link(id, parseBranch(body));
  }

  /** Do photos come in and get read by themselves? null = nothing wrong that we know of. */
  @AlsoAccountant()
  @Get('health')
  async health() {
    return { telegram: await this.groups.health(), reading: this.reading.state().problem };
  }
}
