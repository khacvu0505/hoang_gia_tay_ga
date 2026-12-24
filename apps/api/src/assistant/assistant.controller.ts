import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { AssistantService, parseAsk } from './assistant.service.js';

/** Trợ lý AI: questions about the numbers. It only reads. Owner only: its numbers are of all branches. */
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get()
  status() {
    return this.assistant.status();
  }

  /** Body { question, before? }. Answers { text, pages, people }. */
  @Post('ask')
  @HttpCode(200)
  ask(@CurrentUser() me: Me, @Body() body: unknown) {
    return this.assistant.ask(me.id, parseAsk(body));
  }
}
