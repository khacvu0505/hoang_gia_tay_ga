// Who may call what. Every route is for the owner only, unless it says otherwise with @AlsoManager() or @Public().
import { CanActivate, createParamDecorator, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService, readCookie, type Me } from './auth.service.js';

export type Access = 'public' | 'manager' | 'owner';
export const ACCESS = 'access';
/** No login needed. */
export const Public = () => SetMetadata(ACCESS, 'public' satisfies Access);
/** A trưởng cửa hàng may call it too. The handler must then keep to their store: take @Store() and pass it on. */
export const AlsoManager = () => SetMetadata(ACCESS, 'manager' satisfies Access);

/** The default; only needed on one route of a controller marked @AlsoManager(). */
export const OwnerOnly = () => SetMetadata(ACCESS, 'owner' satisfies Access);

type WithUser = Request & { user?: Me };
const userOf = (ctx: ExecutionContext) => ctx.switchToHttp().getRequest<WithUser>().user!;

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => userOf(ctx));
/** The only store this person may see or change; undefined for the owner (all stores). */
export const Store = createParamDecorator((_: unknown, ctx: ExecutionContext) => storeOf(userOf(ctx)));

export function storeOf(user: Me): number | undefined {
  if (user.role === 'owner') return undefined;
  if (user.branch === null) throw new ForbiddenException('Tài khoản này chưa được gán cửa hàng. Hãy hỏi chủ công ty.');
  return user.branch.id;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const access = this.reflector.getAllAndOverride<Access | undefined>(ACCESS, [ctx.getHandler(), ctx.getClass()]);
    if (access === 'public') return true;
    const req = ctx.switchToHttp().getRequest<WithUser>();
    const user = await this.auth.userFor(readCookie(req.headers.cookie));
    if (!user) throw new UnauthorizedException('Bạn cần đăng nhập.');
    if (user.role !== 'owner' && access !== 'manager') throw new ForbiddenException('Tài khoản của bạn không dùng được phần này.');
    req.user = user;
    return true;
  }
}
