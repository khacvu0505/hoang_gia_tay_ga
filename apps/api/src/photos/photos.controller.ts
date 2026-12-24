import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { KindService, parsePhotoKind } from './kind.service.js';
import { parseFolder, PhotosService } from './photos.service.js';
import { ReadingService } from './reading.service.js';

/** Ảnh sổ thu, hóa đơn on Google Drive: which folder belongs to which branch. Owner only, except the two buttons that are on Duyệt sổ thu. */
@Controller('photos')
export class PhotosController {
  constructor(
    private readonly photos: PhotosService,
    private readonly reading: ReadingService,
    private readonly kinds: KindService,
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

  /** New photos of one branch: looked for, read and compared, the other branches are left alone. */
  @Post('folders/:branchId/scan')
  @HttpCode(200)
  async scanBranch(@Param('branchId', ParseIntPipe) branchId: number) {
    const found = await this.photos.scanBranch(branchId);
    void this.reading.start(branchId);
    return found;
  }

  /** Body { kind: "so_thu" | "hoa_don" | "skip" }: a person says which paper it is; then it is read as that. */
  @AlsoAccountant()
  @Put(':id/kind')
  async setKind(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const done = await this.kinds.set(id, parsePhotoKind(body));
    void this.reading.start();
    return done;
  }

  /** Quét tất cả chi nhánh. Reading takes minutes, so it goes on in the background. */
  @AlsoAccountant()
  @Post('scan')
  @HttpCode(200)
  async scan() {
    const found = await this.photos.run();
    void this.reading.start().then(() => this.photos.noteReading(found.id, this.reading.state().problem));
    return found;
  }
}
