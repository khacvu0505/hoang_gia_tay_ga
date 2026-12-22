import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { parseFolder, PhotosService } from './photos.service.js';
import { ReadingService } from './reading.service.js';

/** Ảnh sổ thu, hóa đơn on Google Drive: which folder belongs to which branch. Owner only. */
@Controller('photos')
export class PhotosController {
  constructor(
    private readonly photos: PhotosService,
    private readonly reading: ReadingService,
  ) {}

  @Get('folders')
  async overview() {
    const [folders, reading] = await Promise.all([this.photos.overview(), this.reading.status()]);
    return { ...folders, reading };
  }

  /** Body { link }: a Drive folder link, or null to take it away. */
  @Put('folders/:branchId')
  setFolder(@Param('branchId', ParseIntPipe) branchId: number, @Body() body: unknown) {
    return this.photos.setFolder(branchId, parseFolder(body));
  }

  /** Quét ngay. Reading takes minutes, so it goes on in the background. */
  @Post('scan')
  @HttpCode(200)
  async scan() {
    const found = await this.photos.run();
    void this.reading.start();
    return found;
  }
}
