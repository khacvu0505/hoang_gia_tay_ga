import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { parseFolder, PhotosService } from './photos.service.js';

/** Ảnh sổ thu, hóa đơn on Google Drive: which folder belongs to which branch. Owner only. */
@Controller('photos')
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Get('folders')
  overview() {
    return this.photos.overview();
  }

  /** Body { link }: a Drive folder link, or null to take it away. */
  @Put('folders/:branchId')
  setFolder(@Param('branchId', ParseIntPipe) branchId: number, @Body() body: unknown) {
    return this.photos.setFolder(branchId, parseFolder(body));
  }

  /** Quét ngay. */
  @Post('scan')
  @HttpCode(200)
  scan() {
    return this.photos.run();
  }
}
