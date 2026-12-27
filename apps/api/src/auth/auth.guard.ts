// Who may call what. Every route is for the owner only, unless it says otherwise with @AlsoAccountant() or @Public().
import { CanActivate, createParamDecorator, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService, readCookie, type Me } from './auth.service.js';

export type Access = 'public' | 'accountant' | 'owner';
export const ACCESS = 'access';
/** No login needed. */
export const Public = () => SetMetadata(ACCESS, 'public' satisfies Access);
/** A kế toán may call it too, for every branch. */
export const AlsoAccountant = () => SetMetadata(ACCESS, 'accountant' satisfies Access);

/** Inside a controller that is open to a kế toán: this one is not. */
export const OwnerOnly = () => SetMetadata(ACCESS, 'owner' satisfies Access);

type WithUser = Request & { user?: Me };
const userOf = (ctx: ExecutionContext) => ctx.switchToHttp().getRequest<WithUser>().user!;

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => userOf(ctx));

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
    // Named one by one: a role this code does not know (an account from before the migration) gets nothing.
    if (user.role !== 'owner' && !(user.role === 'accountant' && access === 'accountant')) throw new ForbiddenException('Tài khoản của bạn không dùng được phần này.');
    req.user = user;
    return true;
  }
}
