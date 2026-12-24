// Makes an account from the terminal. Needed once: the first chủ công ty cannot be made on the page, because nobody can log in yet.
//   pnpm --filter api build && pnpm --filter api user:create --login admin --name "Tên người chủ"
//   … --login cn01 --name "Trưởng CN01" --branch CN01        (a trưởng cửa hàng)
// The password is made up and printed once; --password sets your own.
import 'dotenv/config';
import { parseArgs } from 'node:util';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkNewPassword } from './auth.service.js';
import { parseLogin, parseUser, UsersService } from './users.service.js';

const { values: v } = parseArgs({ options: { login: { type: 'string' }, name: { type: 'string' }, branch: { type: 'string' }, password: { type: 'string' } } });
const prisma = new PrismaService();
try {
  const branch = v.branch ? await prisma.branch.findUnique({ where: { code: v.branch }, select: { id: true } }) : null;
  if (v.branch && !branch) throw new Error(`Không có cửa hàng mã ${v.branch}.`);
  const user = parseUser({ name: v.name, role: branch ? 'manager' : 'owner', branchId: branch?.id });
  const made = await new UsersService(prisma).create(parseLogin(v.login), user, v.password === undefined ? undefined : checkNewPassword(v.password));
  console.log(`Đã tạo tài khoản ${branch ? `trưởng cửa hàng ${v.branch}` : 'chủ công ty'}: ${made.login} / ${made.password}`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
