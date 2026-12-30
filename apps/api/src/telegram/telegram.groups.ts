// The card Nhóm Telegram: which group belongs to which branch, whether photos come, and what is wrong.
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { ReadingService } from '../photos/reading.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { vnDay } from '../reports/schedule.js';
import { TelegramBot } from './telegram.js';
import { TelegramListener } from './telegram.listener.js';

export function parseBranch(body: unknown): number | null {
  const id = (body as { branchId?: unknown } | null | undefined)?.branchId;
  if (id === null) return null;
  if (!Number.isInteger(id) || (id as number) < 1) throw new BadRequestException('Hãy chọn chi nhánh.');
  return id as number;
}
const addressOf = (name: string) => name.split(' · ').at(-1)!;

@Injectable()
export class TelegramGroups {
  private readonly log = new Logger('Telegram');
  constructor(
    private readonly prisma: PrismaService,
    private readonly bot: TelegramBot,
    private readonly listener: TelegramListener,
    private readonly reading: ReadingService,
  ) {}

  async overview(now = Date.now()) {
    const got = { photoId: { not: null } };
    const [branches, groups, today, last, reading] = await Promise.all([
      this.prisma.branch.findMany({ orderBy: { code: 'asc' }, select: { id: true, code: true, name: true } }),
      this.prisma.telegramGroup.findMany({ orderBy: { id: 'asc' }, select: { id: true, title: true, branchId: true, bot: true } }),
      this.prisma.telegramPhoto.groupBy({ by: ['groupId'], where: { ...got, sentAt: { gte: new Date(`${vnDay(now)}T00:00:00+07:00`) } }, _count: true }),
      this.prisma.telegramPhoto.groupBy({ by: ['groupId'], where: got, _max: { sentAt: true } }),
      this.reading.status(),
    ]);
    const card = ({ id, title, bot }: (typeof groups)[number]) => ({ id, title, bot });
    return {
      configured: this.bot.configured,
      botName: this.bot.username,
      problem: this.listener.trouble(now),
      reading,
      /** Without a branch. One the bot was removed from is no longer anybody's question. */
      fresh: groups.filter((g) => g.branchId === null && g.bot !== 'out').map(card),
      branches: branches.map((b) => {
        const g = groups.find((x) => x.branchId === b.id);
        return { ...b, group: g ? card(g) : null, today: today.find((t) => t.groupId === g?.id)?._count ?? 0, waiting: reading.on ? (reading.waitingBy[b.id] ?? 0) : 0, lastAt: last.find((t) => t.groupId === g?.id)?._max.sentAt ?? null };
      }),
    };
  }

  /** null takes the branch away. The photos that came already stay where they are. */
  async link(id: number, branchId: number | null) {
    const [group, branch] = await Promise.all([
      this.prisma.telegramGroup.findUnique({ where: { id }, select: { chatId: true, branchId: true } }),
      branchId === null ? null : this.prisma.branch.findUnique({ where: { id: branchId }, select: { name: true } }),
    ]);
    if (!group) throw new NotFoundException('Không tìm thấy nhóm này.');
    if (branchId !== null && !branch) throw new NotFoundException('Không tìm thấy chi nhánh này.');
    try {
      await this.prisma.telegramGroup.update({ where: { id }, data: { branchId, toldAt: null } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Chi nhánh này đã có nhóm khác.');
      throw e;
    }
    if (branch && branchId !== group.branchId) void this.bot.send(group.chatId, `Nhóm này đã nối với chi nhánh ${addressOf(branch.name)}. Từ giờ gửi ảnh sổ thu và hóa đơn vào đây. Ảnh gửi trước tin này nhờ gửi lại.`).catch((e: Error) => this.log.warn(`linked: ${e.message}`));
    return { id, branchId };
  }

  /** For the warning on Tổng quan and Duyệt sổ thu, and for Nhật ký hệ thống. No codes = all branches. */
  async health(): Promise<{ codes: string[]; why: string } | null> {
    const down = this.listener.trouble();
    if (down) return { codes: [], why: down };
    const bad = await this.prisma.telegramGroup.findMany({ where: { bot: { not: 'ok' }, branchId: { not: null } }, select: { bot: true, branch: { select: { code: true } } } });
    if (!bad.length) return null;
    const out = bad.filter((g) => g.bot === 'out').length;
    const why = out === bad.length ? 'Bot bị xóa khỏi nhóm Telegram.' : out ? 'Bot bị xóa khỏi nhóm Telegram, hoặc chưa có quyền quản trị.' : 'Bot chưa có quyền quản trị trong nhóm Telegram.';
    return { codes: bad.map((g) => g.branch!.code).sort(), why };
  }

  async lastPhoto(): Promise<Date | null> {
    return (await this.prisma.telegramPhoto.findFirst({ where: { photoId: { not: null } }, orderBy: { sentAt: 'desc' }, select: { sentAt: true } }))?.sentAt ?? null;
  }
}
