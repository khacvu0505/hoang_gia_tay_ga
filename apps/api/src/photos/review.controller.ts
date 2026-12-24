import { Body, Controller, Get, Header, HttpCode, Param, ParseIntPipe, Post, Put, StreamableFile } from '@nestjs/common';
import { AlsoManager, CurrentUser, Store } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { PhotosService } from './photos.service.js';
import { ReadingService } from './reading.service.js';
import { parseBill, parseDate, parseIds, parseLine, parseRowNo, ReviewService } from './review.service.js';

/** Duyệt sổ thu. A trưởng cửa hàng sees and settles only their own store. */
@AlsoManager()
@Controller('ledger')
export class ReviewController {
  constructor(
    private readonly review: ReviewService,
    private readonly reading: ReadingService,
    private readonly photos: PhotosService,
  ) {}

  /** Does the automatic way work? null = nothing wrong that we know of. */
  @Get('health')
  async health(@Store() store: number | undefined) {
    return { drive: await this.photos.health(store), reading: this.reading.state().problem };
  }

  /** `any`: show the page in the menu. Also before the first photo when reading is on, because photos can be uploaded there. */
  @Get('count')
  async count(@Store() store: number | undefined) {
    const c = await this.review.count(store);
    return { ...c, any: c.any || this.reading.on };
  }

  @Get('pages')
  list(@Store() store: number | undefined) {
    return this.review.list(store);
  }

  @Get('pages/:id')
  page(@Param('id', ParseIntPipe) id: number, @Store() store: number | undefined) {
    return this.review.page(id, store);
  }

  /** The photo, through us: nobody needs to be let into the Drive folder. The browser keeps it for 10 minutes. */
  @Get('photos/:id')
  @Header('Cache-Control', 'private, max-age=600')
  @Header('X-Content-Type-Options', 'nosniff')
  async photo(@Param('id', ParseIntPipe) id: number, @Store() store: number | undefined) {
    const { data, type } = await this.review.image(id, store);
    return new StreamableFile(data, { type, disposition: 'inline', length: data.length });
  }

  /** Gõ tay sổ thu: the page of a photo that was not read. Answers with its id. */
  @Post('photos/:id/type')
  @HttpCode(200)
  typePage(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.typePage(id, { userId: me.id, store });
  }

  /** Body { rowNo, plate, phone, bike, work, cash, transfer, billId }, money in đồng. Only on a page typed by hand. */
  @Post('pages/:id/lines')
  @HttpCode(200)
  addLine(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.addLine(id, parseRowNo(body), parseLine(body), { userId: me.id, store });
  }

  /** Không gõ nữa: back to the software, while nothing was typed. */
  @Post('pages/:id/untype')
  @HttpCode(200)
  async untype(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: Me, @Store() store: number | undefined) {
    const done = await this.review.untype(id, { userId: me.id, store });
    void this.reading.start();
    return done;
  }

  /** Body { date: "YYYY-MM-DD" }. */
  @Put('pages/:id/date')
  setDate(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.setDate(id, parseDate(body), { userId: me.id, store });
  }

  /** Body { ids }: lines of one page, approved as they were read. */
  @Post('lines/confirm')
  @HttpCode(200)
  confirmMany(@Body() body: unknown, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.confirmMany(parseIds(body), { userId: me.id, store });
  }

  /** Body { plate, phone, bike, work, cash, transfer, billId, replaces? }, money in đồng. `replaces`: the line of a page sent before that this one takes the place of. */
  @Post('lines/:id/confirm')
  @HttpCode(200)
  confirm(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.confirm(id, parseLine(body), { userId: me.id, store });
  }

  /** Body { ids }: lines of one page, left out together. */
  @Post('lines/remove')
  @HttpCode(200)
  removeMany(@Body() body: unknown, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.removeMany(parseIds(body), { userId: me.id, store });
  }

  @Post('lines/:id/remove')
  @HttpCode(200)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.remove(id, { userId: me.id, store });
  }

  @Post('lines/:id/reopen')
  @HttpCode(200)
  reopen(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.reopen(id, { userId: me.id, store });
  }

  /** Body { items: [{ no, work, amount }], notes }, money in đồng. */
  @Put('bills/:id')
  editBill(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.editBill(id, parseBill(body), { userId: me.id, store });
  }

  @Post('bills/:id/remove')
  @HttpCode(200)
  removeBill(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: Me, @Store() store: number | undefined) {
    return this.review.removeBill(id, { userId: me.id, store });
  }
}
