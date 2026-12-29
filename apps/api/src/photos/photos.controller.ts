import { Body, Controller, Param, ParseIntPipe, Put } from '@nestjs/common';
import { AlsoAccountant } from '../auth/auth.guard.js';
import { KindService, parsePhotoKind } from './kind.service.js';
import { ReadingService } from './reading.service.js';

@Controller('photos')
export class PhotosController {
  constructor(
    private readonly reading: ReadingService,
    private readonly kinds: KindService,
  ) {}

  /** Body { kind: "so_thu" | "hoa_don" | "skip" }: a person says which paper it is; then it is read as that. */
  @AlsoAccountant()
  @Put(':id/kind')
  async setKind(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const done = await this.kinds.set(id, parsePhotoKind(body));
    void this.reading.start();
    return done;
  }
}
