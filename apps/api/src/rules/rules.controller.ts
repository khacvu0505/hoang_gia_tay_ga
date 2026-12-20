import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { parseRuleInput, RulesService } from './rules.service.js';

@Controller('rules')
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  list() {
    return this.rules.list();
  }

  /** Same body as POST /rules. Read-only: shows late/absent/early now vs after, nothing is saved. */
  @Post('preview')
  @HttpCode(200)
  preview(@Body() body: unknown) {
    return this.rules.preview(parseRuleInput(body));
  }

  /** Body { branchId: number | null, lateAfter: "HH:MM", graceMin, earlyBefore: "HH:MM", validFrom: "YYYY-MM-DD" }. */
  @Post()
  create(@Body() body: unknown) {
    return this.rules.create(parseRuleInput(body));
  }
}
