import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { AlsoAccountant, CurrentUser, Public } from './auth.guard.js';
import { AuthService, COOKIE, readCookie, SESSION_DAYS, type Me } from './auth.service.js';

/** HttpOnly: page scripts cannot read it. Lax: other websites cannot send it with a POST. Secure whenever the visitor uses https. */
const cookieFor = (req: Request): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
  secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
});

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Body { login, password }. */
  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: { login?: unknown; password?: unknown } | undefined, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<Me> {
    const { token, user } = await this.auth.login(body?.login, body?.password);
    res.cookie(COOKIE, token, { ...cookieFor(req), maxAge: SESSION_DAYS * 86_400_000 });
    return user;
  }

  /** The demo link: in without a password, with the same cookie as a login. 404 unless DEMO_LOGIN is set. */
  @Public()
  @Post('demo')
  @HttpCode(200)
  async demo(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<Me> {
    const { token, user } = await this.auth.demo();
    res.cookie(COOKIE, token, { ...cookieFor(req), maxAge: SESSION_DAYS * 86_400_000 });
    return user;
  }

  @AlsoAccountant()
  @Get('me')
  me(@CurrentUser() user: Me): Me {
    return user;
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readCookie(req.headers.cookie));
    res.clearCookie(COOKIE, cookieFor(req));
    return { ok: true };
  }

  /** Body { oldPassword, newPassword }. */
  @AlsoAccountant()
  @Post('password')
  @HttpCode(200)
  async password(@CurrentUser() user: Me, @Req() req: Request, @Body() body: { oldPassword?: unknown; newPassword?: unknown } | undefined) {
    await this.auth.changePassword(user.id, readCookie(req.headers.cookie), body?.oldPassword, body?.newPassword);
    return { ok: true };
  }
}
