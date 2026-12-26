// Reads Nhật ký hệ thống for the page: is it well now, what broke, what was changed.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PhotosService } from '../photos/photos.service.js';
import { ReadingService } from '../photos/reading.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReportsService } from '../reports/reports.service.js';
import { reasonOf } from './mask.js';

/** What was changed this long before a problem is shown with it. */
export const BEFORE_MIN = 30;
const PAGE = 50;

export type Filter = { who?: string; day?: string };
export type State = { name: string; state: 'ok' | 'bad' | 'off'; text: string };

export function parseFilter(who: unknown, day: unknown): Filter {
  if (day !== undefined && !(typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)))) throw new BadRequestException('day must be YYYY-MM-DD.');
  return { who: typeof who === 'string' && who ? who.slice(0, 100) : undefined, day };
}
const spanOf = (day: string) => {
  const from = new Date(`${day}T00:00:00+07:00`);
  return { gte: from, lt: new Date(from.getTime() + 86_400_000) };
};
const vnTime = (d: Date) => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }).format(d).replace(',', '');

@Injectable()
export class LogReader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly photos: PhotosService,
    private readonly reading: ReadingService,
    private readonly reports: ReportsService,
  ) {}

  /** One that cannot be asked does not hide the others. */
  async status(): Promise<State[]> {
    const parts: [string, () => Promise<Omit<State, 'name'>>][] = [
      ['Database', async () => {
        const t = Date.now();
        await this.prisma.$queryRaw`SELECT 1`;
        return { state: 'ok', text: `trả lời trong ${Date.now() - t} ms` };
      }],
      ['Quét ảnh', async () => {
        const [last, away] = await Promise.all([this.prisma.photoScan.findFirst({ orderBy: { startedAt: 'desc' }, select: { startedAt: true } }), this.photos.health()]);
        if (away) return { state: 'bad', text: `${away.codes.join(', ')} từ ${vnTime(away.since)}: ${away.why}` };
        return last ? { state: 'ok', text: `lần cuối ${vnTime(last.startedAt)}` } : { state: 'off', text: 'chưa quét lần nào' };
      }],
      ['Đọc ảnh (OpenAI)', async () => {
        const { on, problem } = this.reading.state();
        if (!on) return { state: 'off', text: 'chưa nối' };
        return problem ? { state: 'bad', text: problem } : { state: 'ok', text: 'không có lỗi từ lúc máy chủ chạy' };
      }],
      ['Zalo', async () => {
        const { enabled, last, zalo } = await this.reports.overview();
        if (zalo.problem) return { state: 'bad', text: zalo.problem };
        if (!zalo.ready) return { state: 'off', text: 'chưa nối' };
        if (last && last.sent < last.total) return { state: 'bad', text: `lần cuối gửi được ${last.sent}/${last.total}: ${last.note ?? ''}` };
        if (!enabled) return { state: 'off', text: 'đang tắt gửi tự động' };
        return { state: 'ok', text: last ? `lần cuối ${vnTime(last.createdAt)}${last.note ? `: ${last.note}` : ''}` : 'chưa gửi lần nào' };
      }],
      ['Máy chủ', async () => {
        const version = process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7);
        return { state: 'ok', text: `chạy từ ${vnTime(new Date(Date.now() - process.uptime() * 1000))}${version ? `, bản ${version}` : ''}` };
      }],
    ];
    return Promise.all(parts.map(async ([name, ask]) => ({ name, ...(await ask().catch((e: unknown) => ({ state: 'bad' as const, text: reasonOf(e) }))) })));
  }

  /** The same problem is one line, the newest first. */
  problems({ who, day }: Filter) {
    const span = day ? spanOf(day) : null;
    return this.prisma.$queryRaw`
      SELECT code, count(*)::int AS count, count(DISTINCT user_id)::int AS people, min(at) AS first, max(at) AS last,
             (array_agg(kind ORDER BY id DESC))[1] AS kind, (array_agg(text ORDER BY id DESC))[1] AS text,
             (array_agg(route ORDER BY id DESC))[1] AS route, (array_agg(page ORDER BY id DESC))[1] AS page, (array_agg(who ORDER BY id DESC))[1] AS who
      FROM ops.log
      WHERE code IS NOT NULL
        ${who ? Prisma.sql`AND who = ${who}` : Prisma.empty}
        ${span ? Prisma.sql`AND at >= ${span.gte} AND at < ${span.lt}` : Prisma.empty}
      GROUP BY code ORDER BY max(at) DESC LIMIT 200`;
  }

  /** Logins were written until 26/12/2026: those old lines are left out. Failed ones have another text and stay. */
  async actions({ who, day }: Filter, before?: number) {
    const rows = await this.prisma.logEntry.findMany({
      where: { kind: 'action', NOT: { text: 'đăng nhập' }, who, at: day ? spanOf(day) : undefined, id: before ? { lt: before } : undefined },
      select: { id: true, at: true, who: true, text: true, status: true, detail: true },
      orderBy: { id: 'desc' },
      take: PAGE + 1,
    });
    return { rows: rows.slice(0, PAGE), more: rows.length > PAGE };
  }

  /** Everything about one problem, and what was changed shortly before it began and before it came last. */
  async problem(typed: string) {
    const code = typed.trim().toUpperCase().replace(/^(HG-?)?/, 'HG-');
    const where = { code };
    const [times, count, first] = await Promise.all([
      this.prisma.logEntry.findMany({ where, orderBy: { id: 'desc' }, take: 20 }),
      this.prisma.logEntry.count({ where }),
      this.prisma.logEntry.findFirst({ where, orderBy: { id: 'asc' }, select: { at: true } }),
    ]);
    const last = times[0];
    if (!last || !first) throw new NotFoundException('Không có lỗi nào mang mã này trong 90 ngày.');
    const shortlyBefore = (at: Date) => ({ at: { gte: new Date(at.getTime() - BEFORE_MIN * 60_000), lte: at } });
    const changes = await this.prisma.logEntry.findMany({
      where: { kind: 'action', route: { not: 'POST /auth/login' }, OR: [shortlyBefore(first.at), shortlyBefore(last.at)] },
      select: { id: true, at: true, who: true, text: true },
      orderBy: { id: 'desc' },
      take: 30,
    });
    const { stack = [], agent = null } = (last.detail ?? {}) as { stack?: string[]; agent?: string | null };
    return {
      code, count, first: first.at, last: last.at, kind: last.kind, text: last.text, route: last.route, stack, agent, changes,
      times: times.map(({ id, at, who, page, path, status, ms }) => ({ id, at, who, page, path, status, ms })),
    };
  }
}
