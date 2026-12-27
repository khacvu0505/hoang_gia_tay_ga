import { BadRequestException, Body, Controller, Get, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { AssistantService, parseAsk } from './assistant.service.js';

const MAX_AUDIO = 2 * 1024 * 1024; // a minute of speech is under 1 MB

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

  /** multipart/form-data: `file`, one piece of a spoken question. Answers { text }; '' = nothing was said. */
  @Post('listen')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_AUDIO, files: 1 } }))
  listen(@CurrentUser() me: Me, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Chưa có bản ghi âm nào.');
    return this.assistant.listen(me.id, file);
  }
}
