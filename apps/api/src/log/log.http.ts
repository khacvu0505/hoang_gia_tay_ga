// Around every request: what broke gets a code, what was changed gets a sentence. New routes are covered by themselves.
import { ArgumentsHost, CallHandler, Catch, ExecutionContext, HttpException, Injectable, NestInterceptor, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request, Response } from 'express';
import { tap, type Observable } from 'rxjs';
import type { Me } from '../auth/auth.service.js';
import { MAY_BE_SLOW } from './actions.js';
import { LogService, type Where } from './log.service.js';

export const SLOW_MS = 3_000;
type Asked = Request & { user?: Me; log?: { route: string; started: number } };

/** "PUT /users/:id", from the decorators. */
export function routeOf(controller: object, handler: object): string {
  const path = [Reflect.getMetadata(PATH_METADATA, controller), Reflect.getMetadata(PATH_METADATA, handler)].map((p) => String(p).replace(/^\/|\/$/g, '')).filter(Boolean).join('/');
  return `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number]} /${path}`;
}

/** Sent by the web with every call (api.ts). Only a page name: the rest of the address may hold a search. */
const pageOf = (req: Request) => {
  const p = req.headers['x-page'];
  return typeof p === 'string' && /^[a-z-]{1,20}$/.test(p) ? p : null;
};
const whereOf = (req: Asked, status: number): Where => ({
  route: req.log?.route ?? `${req.method} ${(req.route as { path?: string } | undefined)?.path ?? req.path}`,
  path: req.path,
  page: pageOf(req),
  user: req.user,
  status,
  ms: req.log ? Date.now() - req.log.started : undefined,
});

@Injectable()
export class LogInterceptor implements NestInterceptor {
  constructor(private readonly logs: LogService) {}

  async intercept(ctx: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest<Asked>();
    const route = routeOf(ctx.getClass(), ctx.getHandler());
    const asked = () => ({ params: req.params as Record<string, string>, body: req.body as unknown });
    const before = await this.logs.before(route, asked());
    req.log = { route, started: Date.now() };
    return next.handle().pipe(
      tap((result) => {
        const where = whereOf(req, ctx.switchToHttp().getResponse<Response>().statusCode);
        if (route === 'POST /auth/login') where.user = result as Me;
        if (before) void this.logs.done(before, { ...asked(), result }, where);
        if ((where.ms ?? 0) > SLOW_MS && !MAY_BE_SLOW.includes(route)) this.logs.slow(where);
      }),
    );
  }
}

const statusOf = (e: unknown) => (e instanceof HttpException ? e.getStatus() : ((e as { statusCode?: unknown } | null)?.statusCode as number | undefined) ?? 500);

/** Refusals (4xx) go out as they are. Everything else is a problem: the person gets a code to pass on instead of "Internal server error". */
@Catch()
export class LogFilter extends BaseExceptionFilter {
  constructor(private readonly logs: LogService) {
    super();
  }

  override catch(e: unknown, host: ArgumentsHost): void {
    const status = statusOf(e);
    const req = host.switchToHttp().getRequest<Asked>();
    if (status < 500) {
      if (req.path === '/auth/login' && (status === 401 || status === 429)) void this.logs.loginFailed(asLogin(req.body), whereOf(req, status));
      return super.catch(e, host);
    }
    const code = this.logs.problem('error', e, whereOf(req, status));
    const res = host.switchToHttp().getResponse<Response>();
    if (res.headersSent) return void res.end();
    // Ours, in plain words already ("Trợ lý chưa trả lời được…"): kept. Any other message is for the developer only.
    const message = e instanceof HttpException ? e.message : `Có lỗi, chưa làm được. Hãy thử lại; nếu vẫn lỗi, gửi mã ${code} cho kỹ thuật.`;
    res.status(status).json({ statusCode: status, message, code });
  }
}
const asLogin = (body: unknown) => (body as { login?: unknown } | null | undefined)?.login;
