import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { parseLogin, parseUser, UsersService } from './users.service.js';

/** Owner only (the default for every route). */
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  /** Body { login, name, role: "owner" | "manager", branchId? }. Returns the first password once. */
  @Post()
  create(@Body() body: { login?: unknown } | undefined) {
    return this.users.create(parseLogin(body?.login), parseUser(body));
  }

  /** Body { name, role, branchId? }. The login name cannot change. */
  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.users.update(id, parseUser(body));
  }

  /** A new password, returned once. The person is logged out everywhere. */
  @Post(':id/password')
  @HttpCode(200)
  resetPassword(@Param('id', ParseIntPipe) id: number) {
    return this.users.resetPassword(id);
  }

  /** Body { locked: true | false }. */
  @Post(':id/lock')
  @HttpCode(200)
  lock(@Param('id', ParseIntPipe) id: number, @Body('locked') locked: unknown) {
    if (typeof locked !== 'boolean') throw new BadRequestException('locked must be true or false.');
    return this.users.setLocked(id, locked);
  }
}
