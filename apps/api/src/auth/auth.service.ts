import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, HttpException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { UserRole } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkPassword, hashPassword } from './password.js';

export type Me = { id: number; name: string; login: string; role: UserRole };

export const COOKIE = 'hg_session';
export const SESSION_DAYS = 30;
const MAX_FAILS = 5;
const WAIT_MS = 15 * 60_000;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 100;

// The cookie is 32 random bytes: there is nothing to guess, so a plain SHA-256 is enough (unlike a password).
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const ME = { id: true, name: true, login: true, role: true } as const;

export function readCookie(header: string | undefined): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE && value) return value;
  }
  return undefined;
}

export const loginKey = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

export function checkNewPassword(v: unknown): string {
  if (typeof v !== 'string' || v.length < MIN_PASSWORD) throw new BadRequestException(`Mật khẩu cần ít nhất ${MIN_PASSWORD} ký tự.`);
  if (v.length > MAX_PASSWORD) throw new BadRequestException(`Mật khẩu dài tối đa ${MAX_PASSWORD} ký tự.`);
  return v;
}

@Injectable()
export class AuthService {
  /** Wrong passwords per login name. In memory: a restart forgets them, which is fine for one server. */
  private readonly fails = new Map<string, { n: number; until: number }>();
  private readonly dummy = hashPassword('nobody');

  constructor(private readonly prisma: PrismaService) {}

  /** Same answer for an unknown name, a wrong password and a locked account, so nobody learns which names exist. */
  async login(name: unknown, password: unknown, now = Date.now()): Promise<{ token: string; user: Me }> {
    const login = loginKey(name);
    if (!login || typeof password !== 'string' || !password || password.length > MAX_PASSWORD) throw new BadRequestException('Nhập tên đăng nhập và mật khẩu.');
    const f = this.fails.get(login);
    if (f && f.n >= MAX_FAILS && f.until > now) throw new HttpException('Sai quá nhiều lần. Hãy đợi 15 phút rồi thử lại.', 429);

    // Counted before the slow check, so many tries at the same moment do not slip through.
    if (this.fails.size > 10_000) this.fails.clear();
    this.fails.set(login, { n: f && f.until > now ? f.n + 1 : 1, until: now + WAIT_MS });
    const row = await this.prisma.appUser.findUnique({ where: { login }, select: { ...ME, passwordHash: true, lockedAt: true } });
    const ok = await checkPassword(password, row?.passwordHash ?? (await this.dummy));
    if (!row || !ok || row.lockedAt) throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu chưa đúng.');
    this.fails.delete(login);

    const { passwordHash: _hash, lockedAt: _locked, ...user } = row;
    return { token: await this.startSession(row.id, now), user };
  }

  /** The demo link only: DEMO_LOGIN names the account every visitor gets without a password. Not set (the real version): there is no such door. */
  async demo(now = Date.now()): Promise<{ token: string; user: Me }> {
    const login = loginKey(process.env.DEMO_LOGIN);
    const row = login ? await this.prisma.appUser.findUnique({ where: { login }, select: { ...ME, lockedAt: true } }) : null;
    if (!row || row.lockedAt) throw new NotFoundException('Không có bản dùng thử.');
    return { token: await this.startSession(row.id, now), user: { id: row.id, name: row.name, login: row.login, role: row.role } };
  }

  private async startSession(userId: number, now: number): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.session.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
    await this.prisma.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt: new Date(now + SESSION_DAYS * 86_400_000) } });
    return token;
  }

  async userFor(token: string | undefined): Promise<Me | null> {
    if (!token) return null;
    const s = await this.prisma.session.findUnique({ where: { tokenHash: hashToken(token) }, select: { expiresAt: true, user: { select: { ...ME, lockedAt: true } } } });
    if (!s || s.expiresAt.getTime() <= Date.now() || s.user.lockedAt) return null;
    const { lockedAt: _locked, ...user } = s.user;
    return user;
  }

  async logout(token: string | undefined): Promise<void> {
    if (token) await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }

  /** Other browsers of this person are logged out; this one stays. */
  async changePassword(userId: number, token: string | undefined, oldPassword: unknown, newPassword: unknown): Promise<void> {
    const next = checkNewPassword(newPassword);
    const row = await this.prisma.appUser.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
    if (typeof oldPassword !== 'string' || !(await checkPassword(oldPassword, row.passwordHash))) throw new BadRequestException('Mật khẩu hiện tại chưa đúng.');
    const passwordHash = await hashPassword(next);
    await this.prisma.$transaction([
      this.prisma.appUser.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.session.deleteMany({ where: { userId, ...(token ? { NOT: { tokenHash: hashToken(token) } } : {}) } }),
    ]);
  }
}
