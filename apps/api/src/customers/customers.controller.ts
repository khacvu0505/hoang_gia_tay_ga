import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { CustomersService, parseBike, parseCustomer, parseName, parsePage, parsePlate } from './customers.service.js';

/** Khách hàng, shared by all branches. */
@AlsoAccountant()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  /** ?q= part of a phone, a plate or a name · ?page= from 1. */
  @Get()
  list(@Query('q') q: unknown, @Query('page') page: unknown) {
    return this.customers.list(typeof q === 'string' ? q : '', parsePage(page));
  }

  /** Visits without a phone, by plate. Same shape as a customer, with id and phone null. */
  @Get('plate/:plate')
  byPlate(@Param('plate') plate: string) {
    return this.customers.byPlate(parsePlate(plate));
  }

  @Get(':id')
  one(@Param('id', ParseIntPipe) id: number) {
    return this.customers.one(id);
  }

  /** Body { phone, name?, plate?, bike? }. Answers { id, existed }. */
  @Post()
  @HttpCode(200)
  create(@Body() body: unknown) {
    return this.customers.create(parseCustomer(body));
  }

  /** Body { name }. The phone cannot change here: it decides whose history it is. */
  @Put(':id')
  rename(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.customers.rename(id, parseName(body));
  }

  /** Body { plate, bike? }. */
  @Post(':id/bikes')
  @HttpCode(200)
  addBike(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.customers.addBike(id, parseBike(body));
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.customers.remove(id);
  }
}
