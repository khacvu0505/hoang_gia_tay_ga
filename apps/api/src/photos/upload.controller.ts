import { BadRequestException, Body, Controller, Get, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AlsoAccountant, CurrentUser } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { fileName } from '../file-name.js';
import { ReadingService } from './reading.service.js';
import { PhotoUploadService } from './upload.service.js';

const MAX_BYTES = 20 * 1024 * 1024; // the reader takes no more than this

/** Tải ảnh lên, on Duyệt sổ thu. */
@AlsoAccountant()
@Controller('ledger/uploads')
export class PhotoUploadController {
  constructor(
    private readonly uploads: PhotoUploadService,
    private readonly reading: ReadingService,
  ) {}

  @Get()
  list() {
    return this.uploads.list();
  }

  /** multipart/form-data: `file` (one photo) and `branchId`. Reading goes on in the background. */
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  async add(@CurrentUser() me: Me, @UploadedFile() file: Express.Multer.File | undefined, @Body('branchId') branch?: string) {
    if (!file) throw new BadRequestException('Chưa có ảnh nào.');
    const branchId = Number(branch);
    if (!Number.isInteger(branchId) || branchId < 1) throw new BadRequestException('Hãy chọn chi nhánh.');
    const done = await this.uploads.add(branchId, fileName(file).slice(0, 200), file.buffer, me.id);
    void this.reading.start(branchId); // only this branch: the photos from Telegram wait for the evening
    return done;
  }

  /** Đọc ngay, and Đọc lại, for example after the OpenAI account was topped up. Body { branchId } = only that branch, without it all. */
  @Post('read')
  @HttpCode(200)
  read(@Body('branchId') branchId?: unknown) {
    if (branchId !== undefined && (!Number.isInteger(branchId) || (branchId as number) < 1)) throw new BadRequestException('Hãy chọn chi nhánh.');
    void this.reading.start(branchId as number | undefined);
    return { on: this.reading.on };
  }
}
