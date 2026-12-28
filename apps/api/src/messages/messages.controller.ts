import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { AlsoAccountant, CurrentUser } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { parseCustomerId, parseHistory, parseMessage, parseSend } from './input.js';
import { MessagesService } from './messages.service.js';

/** Nhắn tin khách. The owner and the kế toán both set it up (user, 28/12). */
@AlsoAccountant()
@Controller('messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  overview() {
    return this.messages.overview();
  }

  /** The same fields as a save, and `id` when it is saved already. */
  @Get('first')
  first(@Query() query: Record<string, unknown>) {
    const id = Number(query.id);
    return this.messages.first(parseMessage(query), Number.isInteger(id) && id > 0 ? id : null);
  }

  @Get('next')
  next() {
    return this.messages.next();
  }

  @Get('history')
  history(@Query('q') q?: unknown, @Query('show') show?: unknown, @Query('page') page?: unknown) {
    return this.messages.history(parseHistory(q, show, page));
  }

  @Get('stops')
  stops() {
    return this.messages.stops();
  }

  /** Body { customerId }. */
  @Post('stops')
  @HttpCode(200)
  addStop(@Body() body: unknown, @CurrentUser() user: Me) {
    return this.messages.setStop(parseCustomerId(body), true, user.name);
  }

  @Delete('stops/:id')
  removeStop(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: Me) {
    return this.messages.setStop(id, false, user.name);
  }

  /** Body { group, waitN, waitUnit, template, startDay, endDay: "YYYY-MM-DD" | null }. Always a Nháp. */
  @Post()
  create(@Body() body: unknown) {
    return this.messages.create(parseMessage(body));
  }

  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.messages.update(id, parseMessage(body));
  }

  @Post(':id/run')
  @HttpCode(200)
  run(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: Me) {
    return this.messages.run(id, user.name);
  }

  @Post(':id/stop')
  @HttpCode(200)
  stop(@Param('id', ParseIntPipe) id: number) {
    return this.messages.stop(id);
  }

  /** Body { send: boolean }: the tick beside a name on the list of the next sending. */
  @Put(':id/next/:customerId')
  choose(@Param('id', ParseIntPipe) id: number, @Param('customerId', ParseIntPipe) customerId: number, @Body() body: unknown) {
    return this.messages.choose(id, customerId, parseSend(body));
  }
}
