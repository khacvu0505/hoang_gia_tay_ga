// Writes Nhật ký hệ thống. Nothing here may stop or slow down the work it reports on: a failure to write only goes to the server's text log.
import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ACTIONS, changesOf, type Action, type Row } from './actions.js';
import { codeOf, mask, reasonOf, stackOf } from './mask.js';

export const KEEP_DAYS = 90;
/** A broken page that asks again and again must not fill the database. */
export const MAX_PROBLEMS_A_MINUTE = 60;

export type Who = { id: number; login: string } | null | undefined;
export type Where = { route: string; path?: string; page?: string | null; user?: Who; status?: number; ms?: number };
export type Before = { action: Action; row: Row | null; about: string | null };
type Asked = { params: Record<string, string>; body: unknown; result?: unknown };

const asObject = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});
const empty = (v: string | null) => v ?? 'trống';

@Injectable()
export class LogService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('Log');
  private timer?: NodeJS.Timeout;
  private minute = { at: 0, n: 0 };
  /** The clocks try again every minute: once in 10 minutes says enough. */
  private readonly jobs = new Map<string, number>();
  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    void this.clean();
    this.timer = setInterval(() => void this.clean(), 86_400_000);
    this.timer.unref();
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  // ---------- problems ----------

  /** Something broke. Answers with its code at once; saving goes on by itself. */
  problem(kind: 'error' | 'job', e: unknown, where: Where): string {
    const text = reasonOf(e);
    const stack = stackOf(e instanceof Error ? e.stack : undefined);
    const name = e instanceof Error ? e.name : '';
    // The place without its line number: that moves with every change of the file.
    const code = codeOf(kind, where.route, name, text, stack[0]?.replace(/:\d+:\d+\)?$/, ''));
    this.log.error(`${code} ${where.route}: ${text}`, stack.join('\n'));
    if (kind === 'job') {
      if (Date.now() - (this.jobs.get(code) ?? 0) < 600_000) return code;
      this.jobs.set(code, Date.now());
    }
    this.save({ kind, code, text, detail: { name, stack } }, where);
    return code;
  }

  browser(text: string, stack: string, agent: string, where: Where): string {
    const said = mask(text);
    const code = codeOf('browser', where.page ?? '', said);
    this.save({ kind: 'browser', code, text: said, detail: { stack: stackOf(stack), agent: mask(agent, 200) } }, where);
    return code;
  }

  slow(where: Where): void {
    this.save({ kind: 'slow', code: codeOf('slow', where.route), text: 'Chạy quá 3 giây' }, where);
  }

  // ---------- actions ----------

  /** The old values, read before the request changes them. */
  async before(route: string, asked: Asked): Promise<Before | null> {
    const action = ACTIONS[route];
    if (!action) return null;
    const c = { id: Number(asked.params.id) || 0, p: asked.params, body: asObject(asked.body) };
    const look = async <T>(f: ((db: PrismaService, x: typeof c) => Promise<T | null>) | undefined) => {
      try {
        return f && (await f(this.prisma, c));
      } catch {
        return null; // a wrong id, or the database away: the request itself will say so
      }
    };
    const [row, about] = await Promise.all([look(action.row), look(action.about)]);
    return { action, row: row ?? null, about: about ?? null };
  }

  async done({ action, row: was, about }: Before, asked: Asked, where: Where): Promise<void> {
    try {
      const result = asObject(asked.result);
      const c = { id: Number(asked.params.id ?? result.id) || 0, p: asked.params, body: asObject(asked.body), result, about };
      const now = action.row ? await action.row(this.prisma, c) : null;
      const said = typeof action.say === 'string' ? action.say : action.say({ ...c, row: now ?? was });
      const changes = changesOf(was, now).map((x) => ({ what: x.what, from: x.from && mask(x.from, 200), to: x.to && mask(x.to, 200) }));
      const short = was && now && changes.length ? `: ${changes.slice(0, 3).map((x) => `${x.what} ${empty(x.from)} → ${empty(x.to)}`).join(', ')}` : '';
      this.save({ kind: 'action', text: mask(said.trim() + short), ...(changes.length ? { detail: { changes } } : {}) }, where);
    } catch (e) {
      this.log.warn(`Not logged: ${where.route}: ${reasonOf(e)}`);
    }
  }

  /** The typed name is kept only when it is a real account: people type their password in the wrong box. */
  async loginFailed(typed: unknown, where: Where): Promise<void> {
    const login = typeof typed === 'string' ? typed.trim().toLowerCase().slice(0, 100) : '';
    const user = login ? await this.prisma.appUser.findUnique({ where: { login }, select: { id: true, login: true } }).catch(() => null) : null;
    if (!this.room()) return;
    const text = where.status === 429 ? 'đăng nhập sai quá nhiều lần, bị chặn 15 phút' : 'đăng nhập không được';
    this.save({ kind: 'action', text: user ? text : `${text} (tên không có trong hệ thống)` }, { ...where, user: user && { id: user.id, login: user.login } });
  }

  // ---------- saving ----------

  private room(now = Date.now()): boolean {
    if (now - this.minute.at >= 60_000) this.minute = { at: now, n: 0 };
    return ++this.minute.n <= MAX_PROBLEMS_A_MINUTE;
  }

  private save(row: { kind: string; code?: string; text: string; detail?: Prisma.InputJsonObject }, { user, path, page, ...where }: Where): void {
    if (row.code && !this.room()) return;
    const data = { ...row, ...where, page: page ?? null, path: path ? mask(path, 200) : null, userId: user?.id ?? null, who: user?.login ?? null };
    // Started inside a function: a database client that throws at once is caught too.
    void (async () => this.prisma.logEntry.create({ data, select: { id: true } }))().catch((e: unknown) => this.log.warn(`Not saved: ${reasonOf(e)}`));
  }

  private async clean(now = Date.now()): Promise<void> {
    try {
      await this.prisma.logEntry.deleteMany({ where: { at: { lt: new Date(now - KEEP_DAYS * 86_400_000) } } });
    } catch (e) {
      this.log.warn(`Old lines not removed: ${reasonOf(e)}`);
    }
  }
}
