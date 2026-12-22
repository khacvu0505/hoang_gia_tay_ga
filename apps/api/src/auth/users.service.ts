// Người dùng: accounts, made and managed by the owner only.
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, UserRole } from '../generated/prisma/client.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loginKey } from './auth.service.js';
import { hashPassword, newPassword } from './password.js';

export type UserInput = { name: string; role: UserRole; branchId: number | null };
const LOGIN = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export function parseLogin(v: unknown): string {
  const login = loginKey(v);
  if (!LOGIN.test(login)) throw new BadRequestException('Tên đăng nhập dài 3–30 ký tự, chỉ gồm chữ không dấu, số, dấu chấm hoặc gạch.');
  return login;
}

export function parseUser(body: unknown): UserInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim().normalize('NFC') : '';
  if (!name || name.length > 120) throw new BadRequestException('Nhập họ tên (tối đa 120 ký tự).');
  if (b.role !== 'owner' && b.role !== 'manager') throw new BadRequestException('Chọn vai trò.');
  if (b.role === 'owner') return { name, role: 'owner', branchId: null };
  if (!Number.isInteger(b.branchId) || (b.branchId as number) < 1) throw new BadRequestException('Chọn cửa hàng cho trưởng cửa hàng.');
  return { name, role: 'manager', branchId: b.branchId as number };
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Never returns the password hash. */
  async list() {
    const rows = await this.prisma.appUser.findMany({
      select: { id: true, login: true, name: true, role: true, lockedAt: true, branch: { select: { id: true, code: true, name: true } } },
      orderBy: [{ role: 'asc' }, { login: 'asc' }],
    });
    return rows.map(({ lockedAt, ...u }) => ({ ...u, locked: lockedAt !== null }));
  }

  /** The password is made here and returned once. */
  async create(login: string, input: UserInput, password = newPassword()) {
    const passwordHash = await hashPassword(password);
    const { id } = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, 'core.app_user');
      await this.checkBranch(tx, input.branchId);
      if (await tx.appUser.findUnique({ where: { login }, select: { id: true } })) throw new ConflictException(`Tên đăng nhập ${login} đã có người dùng.`);
      return tx.appUser.create({ data: { login, ...input, passwordHash }, select: { id: true } });
    });
    return { id, login, password };
  }

  /** Takes effect at once: the role and store are read again on every call. */
  async update(id: number, input: UserInput) {
    await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, 'core.app_user');
      await this.checkBranch(tx, input.branchId);
      if (input.role !== 'owner') await this.keepAnOwner(tx, id);
      const res = await tx.appUser.updateMany({ where: { id }, data: input });
      if (res.count === 0) throw new NotFoundException('Không tìm thấy tài khoản này.');
    });
    return { id };
  }

  async resetPassword(id: number) {
    const password = newPassword();
    const passwordHash = await hashPassword(password);
    const login = await this.prisma.$transaction(async (tx) => {
      const u = await tx.appUser.findUnique({ where: { id }, select: { login: true } });
      if (!u) throw new NotFoundException('Không tìm thấy tài khoản này.');
      await tx.appUser.update({ where: { id }, data: { passwordHash } });
      await tx.session.deleteMany({ where: { userId: id } });
      return u.login;
    });
    return { id, login, password };
  }

  /** A locked person is logged out everywhere. Accounts are not deleted, so files still say who sent them. */
  async setLocked(id: number, locked: boolean) {
    await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, 'core.app_user');
      if (locked) await this.keepAnOwner(tx, id);
      const res = await tx.appUser.updateMany({ where: { id }, data: { lockedAt: locked ? new Date() : null } });
      if (res.count === 0) throw new NotFoundException('Không tìm thấy tài khoản này.');
      if (locked) await tx.session.deleteMany({ where: { userId: id } });
    });
    return { id, locked };
  }

  private async keepAnOwner(tx: Prisma.TransactionClient, exceptId: number) {
    const others = await tx.appUser.count({ where: { role: 'owner', lockedAt: null, NOT: { id: exceptId } } });
    if (others === 0) throw new ConflictException('Phải còn ít nhất một tài khoản chủ công ty đang dùng được.');
  }

  private async checkBranch(tx: Prisma.TransactionClient, id: number | null) {
    if (id !== null && !(await tx.branch.findUnique({ where: { id }, select: { id: true } }))) throw new BadRequestException('Không tìm thấy cửa hàng này.');
  }
}
