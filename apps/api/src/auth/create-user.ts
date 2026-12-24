// Makes an account from the terminal. Needed once: the first chủ công ty cannot be made on the page, because nobody can log in yet.
//   pnpm --filter api build && pnpm --filter api user:create --login admin --name "Tên người chủ"
//   … --login ketoan --name "Kế toán" --role accountant        (a kế toán; without --role: a chủ công ty)
// The password is made up and printed once; --password sets your own.
import 'dotenv/config';
import { parseArgs } from 'node:util';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkNewPassword } from './auth.service.js';
import { parseLogin, parseUser, UsersService } from './users.service.js';

const { values: v } = parseArgs({ options: { login: { type: 'string' }, name: { type: 'string' }, role: { type: 'string', default: 'owner' }, password: { type: 'string' } } });
const prisma = new PrismaService();
try {
  const user = parseUser({ name: v.name, role: v.role });
  const made = await new UsersService(prisma).create(parseLogin(v.login), user, v.password === undefined ? undefined : checkNewPassword(v.password));
  console.log(`Đã tạo tài khoản ${user.role === 'owner' ? 'chủ công ty' : 'kế toán'}: ${made.login} / ${made.password}`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
