import { Body, Controller, Get, Header, HttpCode, Param, ParseIntPipe, Post, Put, Res, StreamableFile } from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import { AlsoAccountant, CurrentUser } from '../auth/auth.guard.js';
import type { Me } from '../auth/auth.service.js';
import { PhotosService } from './photos.service.js';
import { ReadingService } from './reading.service.js';
import { parseBill, parseDate, parseIds, parseLine, parseRowNo, ReviewService } from './review.service.js';

/** Duyệt sổ thu, of every branch. The kế toán approves; the owner can too. */
@AlsoAccountant()
@Controller('ledger')
export class ReviewController {
  constructor(
    private readonly review: ReviewService,
    private readonly reading: ReadingService,
    private readonly photos: PhotosService,
  ) {}

  /** Does the automatic way work? null = nothing wrong that we know of. */
  @Get('health')
  async health() {
    return { drive: await this.photos.health(), reading: this.reading.state().problem };
  }

  /** `any`: show the page in the menu. Also before the first photo when reading is on, because photos can be uploaded there. */
  @Get('count')
  async count() {
    const c = await this.review.count();
    return { ...c, any: c.any || this.reading.on };
  }

  @Get('pages')
  list() {
    return this.review.list();
  }

  @Get('pages/:id')
  page(@Param('id', ParseIntPipe) id: number) {
    return this.review.page(id);
  }

  /** The photo, through us: nobody needs to be let into the Drive folder. The browser keeps it for 10 minutes, but never an error: Drive is often away for a moment only. */
  @Get('photos/:id')
  @Header('X-Content-Type-Options', 'nosniff')
  async photo(@Param('id', ParseIntPipe) id: number, @Res({ passthrough: true }) res: ServerResponse) {
    const { data, type } = await this.review.image(id);
    res.setHeader('Cache-Control', 'private, max-age=600'); // @Header() would put it on errors too
    return new StreamableFile(data, { type, disposition: 'inline', length: data.length });
  }

  /** Gõ tay sổ thu: the page of a photo that was not read. Answers with its id. */
  @Post('photos/:id/type')
  @HttpCode(200)
  typePage(@Param('id', ParseIntPipe) id: number) {
    return this.review.typePage(id);
  }

  /** Body { rowNo, plate, phone, bike, work, cash, transfer, billId }, money in đồng. Only on a page typed by hand. */
  @Post('pages/:id/lines')
  @HttpCode(200)
  addLine(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @CurrentUser() me: Me) {
    return this.review.addLine(id, parseRowNo(body), parseLine(body), { userId: me.id });
  }

  /** Không gõ nữa: back to the software, while nothing was typed. */
  @Post('pages/:id/untype')
  @HttpCode(200)
  async untype(@Param('id', ParseIntPipe) id: number) {
    const done = await this.review.untype(id);
    void this.reading.start();
    return done;
  }

  /** Body { date: "YYYY-MM-DD" }. */
  @Put('pages/:id/date')
  setDate(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @CurrentUser() me: Me) {
    return this.review.setDate(id, parseDate(body), { userId: me.id });
  }

  /** Body { ids }: lines of one page, approved as they were read. */
  @Post('lines/confirm')
  @HttpCode(200)
  confirmMany(@Body() body: unknown, @CurrentUser() me: Me) {
    return this.review.confirmMany(parseIds(body), { userId: me.id });
  }

  /** Body { plate, phone, bike, work, cash, transfer, billId, replaces? }, money in đồng. `replaces`: the line of a page sent before that this one takes the place of. */
  @Post('lines/:id/confirm')
  @HttpCode(200)
  confirm(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @CurrentUser() me: Me) {
    return this.review.confirm(id, parseLine(body), { userId: me.id });
  }

  /** Body { ids }: lines of one page, left out together. */
  @Post('lines/remove')
  @HttpCode(200)
  removeMany(@Body() body: unknown, @CurrentUser() me: Me) {
    return this.review.removeMany(parseIds(body), { userId: me.id });
  }

  @Post('lines/:id/remove')
  @HttpCode(200)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: Me) {
    return this.review.remove(id, { userId: me.id });
  }

  @Post('lines/:id/reopen')
  @HttpCode(200)
  reopen(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: Me) {
    return this.review.reopen(id, { userId: me.id });
  }

  /** Body { items: [{ no, work, amount }], notes, date?, plate? }, money in đồng. No date or plate = not touched. */
  @Put('bills/:id')
  editBill(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @CurrentUser() me: Me) {
    return this.review.editBill(id, parseBill(body), { userId: me.id });
  }

  @Post('bills/:id/remove')
  @HttpCode(200)
  removeBill(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: Me) {
    return this.review.removeBill(id, { userId: me.id });
  }

  /** Back to waiting, never approved. */
  @Post('bills/:id/reopen')
  @HttpCode(200)
  reopenBill(@Param('id', ParseIntPipe) id: number, @CurrentUser() me: Me) {
    return this.review.reopenBill(id, { userId: me.id });
  }
}
