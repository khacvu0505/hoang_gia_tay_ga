// Photos from the Telegram groups of the branches: noted when they come, then downloaded and kept like an uploaded photo. From there they go the same way as all others.
import { HttpException, Injectable, Logger, Optional } from '@nestjs/common';
import { LogService } from '../log/log.service.js';
import { ReadingService } from '../photos/reading.service.js';
import { PhotoUploadService } from '../photos/upload.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type BotStatus, readUpdate, TelegramBot, TelegramError } from './telegram.js';

const AT_ONCE = 4;
/** No new photo for this long: the group is told how many came. */
export const QUIET_MS = 5_000;
const FIRST_WAIT_MS = 30_000;
const MAX_WAIT_MS = 3_600_000;
/** After this long a photo that cannot be downloaded is given up, and the group is asked to send it again. */
const GIVE_UP_MS = 48 * 3_600_000;
/** Telegram says no to this photo. It says the same to one that is "temporarily unavailable", so it is asked this often, over some minutes. */
const REFUSALS = 5;
export const LOST = 'Không tải được, nhờ gửi lại';
export const NO_BRANCH = 'Nhóm này chưa được nối với chi nhánh nào, nên ảnh chưa được lưu. Khi nối xong bot sẽ báo để gửi lại.';

type Waiting = { id: number; messageId: number; fileId: string; sentAt: Date; tries: number; group: { branchId: number | null } };

/** "Đã nhận 20 ảnh." and why others were not taken. */
export function answerText(rows: { photoId: number | null; error: string | null }[]): string {
  const good = rows.filter((r) => r.photoId !== null).length;
  const why = new Map<string, number>();
  for (const r of rows) if (r.photoId === null) why.set(r.error ?? LOST, (why.get(r.error ?? LOST) ?? 0) + 1);
  return [...(good ? [`Đã nhận ${good} ảnh.`] : []), ...[...why].map(([e, n]) => `${n} ảnh không nhận được: ${e.replace(/\.$/, '')}.`)].join('\n');
}

@Injectable()
export class TelegramService {
  private readonly log = new Logger('Telegram');
  constructor(
    private readonly prisma: PrismaService,
    private readonly bot: TelegramBot,
    private readonly uploads: PhotoUploadService,
    private readonly reading: ReadingService,
    @Optional() private readonly logs?: LogService,
  ) {}

  /** Writes down what came. Only after that may Telegram forget it. True = there is a photo to download. */
  async accept(update: unknown): Promise<boolean> {
    const news = readUpdate(update);
    if (!news?.group) return false;
    const { chatId, title } = news.group;
    if (news.movedTo) {
      await this.move(chatId, news.movedTo);
      return false;
    }
    const bot = news.bot && { bot: news.bot };
    const group = await this.prisma.telegramGroup.upsert({ where: { chatId }, create: { chatId, title, ...bot }, update: { title, ...bot }, select: { id: true, branchId: true } });
    if (!news.photo) return false;
    if (group.branchId === null) {
      await this.tellNoBranch(group.id, chatId);
      return false;
    }
    // The same update can come twice.
    const { count } = await this.prisma.telegramPhoto.createMany({ data: [{ groupId: group.id, chatId, ...news.photo }], skipDuplicates: true });
    return count > 0;
  }

  /** Once, not for each photo. Said again only after the group had a branch and lost it. */
  private async tellNoBranch(id: number, chatId: string) {
    const { count } = await this.prisma.telegramGroup.updateMany({ where: { id, toldAt: null }, data: { toldAt: new Date() } });
    if (count) void this.bot.send(chatId, NO_BRANCH).catch((e: Error) => this.log.warn(`no branch: ${e.message}`)); // the next news does not wait for it
  }

  /** Asks Telegram how the bot stands in every group: news of a change is lost when the app was off for more than a day. */
  async check(): Promise<void> {
    if (!(await this.bot.me().catch(() => null))) return; // Telegram is away; also has the name of the bot ready for the card
    for (const g of await this.prisma.telegramGroup.findMany({ select: { id: true, chatId: true, bot: true } })) {
      let bot: BotStatus | null;
      try {
        bot = await this.bot.status(g.chatId);
      } catch (e) {
        if (!(e instanceof TelegramError)) throw e;
        if (e.code === 0) return; // Telegram is away: asked again next time
        bot = e.code === 403 ? 'out' : null;
      }
      if (bot && bot !== g.bot) await this.prisma.telegramGroup.update({ where: { id: g.id }, data: { bot } });
    }
  }

  /** Telegram gave the group a new id. The new one may have been seen already, then without a branch. */
  private async move(from: string, to: string) {
    const known = await this.prisma.telegramGroup.findMany({ where: { chatId: { in: [from, to] } }, select: { id: true, chatId: true, branchId: true } });
    const old = known.find((g) => g.chatId === from);
    if (!old || known.some((g) => g.chatId === to && g.branchId !== null)) return;
    await this.prisma.$transaction([this.prisma.telegramGroup.deleteMany({ where: { chatId: to, branchId: null } }), this.prisma.telegramGroup.update({ where: { id: old.id }, data: { chatId: to } })]);
  }

  /** Downloads what waits, has it sorted, and tells the groups. */
  async tick(now = Date.now()): Promise<void> {
    if (!this.bot.configured) return;
    const branches = new Set<number>();
    for (;;) {
      const rows = await this.prisma.telegramPhoto.findMany({
        where: { doneAt: null, retryAt: { lte: new Date(now) }, group: { branchId: { not: null } } },
        orderBy: { id: 'asc' },
        take: AT_ONCE,
        select: { id: true, messageId: true, fileId: true, sentAt: true, tries: true, group: { select: { branchId: true } } },
      });
      if (!rows.length) break;
      const done = await Promise.all(rows.map((r) => this.fetch(r, now)));
      rows.forEach((r, i) => done[i] === 'new' && branches.add(r.group.branchId!));
      if (done.every((d) => d === 'later')) break; // Telegram is away: the others need not try one by one
    }
    for (const id of branches) void this.reading.sort(id);
    await this.answer(now);
  }

  private async fetch(r: Waiting, now: number): Promise<'new' | 'known' | 'refused' | 'later'> {
    try {
      const { id, added } = await this.uploads.add(r.group.branchId!, `telegram-${r.messageId}.jpg`, await this.bot.file(r.fileId), null, r.sentAt);
      await this.settle(r.id, { photoId: id, error: null });
      return added ? 'new' : 'known';
    } catch (e) {
      if (e instanceof HttpException && e.getStatus() < 500) {
        await this.settle(r.id, { error: e.message }); // not a picture, or another branch sent it: never different later
        return 'refused';
      }
      if (!(e instanceof TelegramError)) this.logs?.problem('job', e, { route: 'Nhận ảnh Telegram' });
      if ((e instanceof TelegramError && e.final && r.tries + 1 >= REFUSALS) || now - r.sentAt.getTime() > GIVE_UP_MS) {
        this.logs?.problem('job', new Error(`Bỏ một ảnh Telegram không tải được: ${(e as Error).message}`), { route: 'Nhận ảnh Telegram' });
        await this.settle(r.id, { error: LOST });
        return 'refused';
      }
      const wait = Math.max(Math.min(FIRST_WAIT_MS * 2 ** r.tries, MAX_WAIT_MS), e instanceof TelegramError ? e.waitMs : 0);
      await this.prisma.telegramPhoto.update({ where: { id: r.id }, data: { tries: r.tries + 1, retryAt: new Date(now + wait), error: e instanceof TelegramError ? e.message : 'Hệ thống gặp lỗi' } });
      return 'later';
    }
  }

  private settle(id: number, data: { photoId?: number; error: string | null }) {
    return this.prisma.telegramPhoto.update({ where: { id }, data: { ...data, doneAt: new Date() } });
  }

  private async answer(now: number) {
    const rows = await this.prisma.telegramPhoto.findMany({ where: { doneAt: { not: null }, answeredAt: null }, orderBy: { id: 'asc' }, select: { id: true, groupId: true, photoId: true, error: true, group: { select: { chatId: true } } } });
    for (const groupId of new Set(rows.map((r) => r.groupId))) {
      const mine = rows.filter((r) => r.groupId === groupId);
      const coming = await this.prisma.telegramPhoto.count({ where: { groupId, createdAt: { gt: new Date(now - QUIET_MS + 500) } } });
      if (coming) continue; // still sending: one answer for all of them
      // Written down first: better no answer than two.
      const { count } = await this.prisma.telegramPhoto.updateMany({ where: { id: { in: mine.map((r) => r.id) }, answeredAt: null }, data: { answeredAt: new Date(now) } });
      if (!count) continue;
      await this.bot.send(mine[0].group.chatId, answerText(mine)).catch((e: Error) => this.log.warn(`answer: ${e.message}`));
    }
  }
}
