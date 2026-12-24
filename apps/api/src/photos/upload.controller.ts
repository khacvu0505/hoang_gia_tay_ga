import { BadRequestException, Body, Controller, Get, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AlsoManager, CurrentUser, Store } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { ReadingService } from './reading.service.js';
import { PhotoUploadService } from './upload.service.js';

const MAX_BYTES = 20 * 1024 * 1024; // the reader takes no more than this

/** Tải ảnh lên, on Duyệt sổ thu. A trưởng cửa hàng uploads and sees only for their own store. */
@AlsoManager()
@Controller('ledger/uploads')
export class PhotoUploadController {
  constructor(
    private readonly uploads: PhotoUploadService,
    private readonly reading: ReadingService,
  ) {}

  @Get()
  list(@Store() store: number | undefined) {
    return this.uploads.list(store);
  }

  /** multipart/form-data: `file` (one photo) and, from the owner, `branchId`. Reading goes on in the background. */
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  async add(@CurrentUser() me: Me, @Store() store: number | undefined, @UploadedFile() file: Express.Multer.File | undefined, @Body('branchId') branch?: string) {
    if (!file) throw new BadRequestException('Chưa có ảnh nào.');
    const branchId = store ?? Number(branch);
    if (!Number.isInteger(branchId) || branchId < 1) throw new BadRequestException('Hãy chọn chi nhánh.');
    // Browsers send the name as UTF-8; multer reads it as latin1.
    const done = await this.uploads.add(branchId, Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 200), file.buffer, me.id);
    void this.reading.start();
    return done;
  }

  /** Thử đọc lại, for example after the OpenAI account was topped up. */
  @Post('read')
  @HttpCode(200)
  read() {
    void this.reading.start();
    return { on: this.reading.on };
  }
}
