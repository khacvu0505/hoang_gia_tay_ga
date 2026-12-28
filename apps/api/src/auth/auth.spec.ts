// Login and access, through real HTTP routes with a fake database.
import 'reflect-metadata';
import { RequestMethod, type INestApplication } from '@nestjs/common';
import { METHOD_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ACCESS } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { checkPassword, hashPassword, newPassword } from './password.js';
import { parseLogin, parseUser, UsersService } from './users.service.js';

type Row = Record<string, unknown>;

/** Only the calls these tests need; `seen` keeps the filters the services asked with. */
async function fakeDb() {
  const users: Row[] = [
    { id: 1, login: 'chu', name: 'Chủ', role: 'owner', lockedAt: null, passwordHash: await hashPassword('mat-khau-chu') },
    { id: 2, login: 'ketoan', name: 'Kế toán', role: 'accountant', lockedAt: null, passwordHash: await hashPassword('mat-khau-kt') },
    { id: 3, login: 'khoa', name: 'Đã khoá', role: 'owner', lockedAt: new Date(), passwordHash: await hashPassword('mat-khau-khoa') },
    { id: 4, login: 'cn01', name: 'Trưởng cũ', role: 'manager', lockedAt: null, passwordHash: await hashPassword('mat-khau-04') },
  ];
  const sessions = new Map<string, { userId: number; expiresAt: Date }>();
  const seen: Row[] = [];
  const db = {
    appUser: {
      findUnique: async ({ where }: { where: Row }) => users.find((u) => u.login === where.login || u.id === where.id) ?? null,
      count: async ({ where }: { where: { NOT: { id: number } } }) => users.filter((u) => u.role === 'owner' && u.lockedAt === null && u.id !== where.NOT.id).length,
      updateMany: async ({ where, data }: { where: Row; data: Row }) => (Object.assign(users.find((u) => u.id === where.id)!, data), { count: 1 }),
    },
    session: {
      create: async ({ data }: { data: { tokenHash: string; userId: number; expiresAt: Date } }) => void sessions.set(data.tokenHash, data),
      findUnique: async ({ where }: { where: { tokenHash: string } }) => {
        const s = sessions.get(where.tokenHash);
        return s ? { ...s, user: users.find((u) => u.id === s.userId) } : null;
      },
      deleteMany: async ({ where }: { where: { tokenHash?: string; userId?: number } }) => {
        for (const [k, s] of sessions) if (k === where.tokenHash || s.userId === where.userId) sessions.delete(k);
      },
    },
    uploadFile: { findMany: async ({ where }: { where: Row }) => (seen.push(where), []), findUnique: async () => ({ id: 9, branchId: 2 }) },
    $executeRaw: async () => 0,
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return { db, users, sessions, seen };
}

let app: INestApplication<App>;
let fake: Awaited<ReturnType<typeof fakeDb>>;
beforeEach(async () => {
  fake = await fakeDb();
  const mod = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PrismaService).useValue(fake.db).compile();
  app = mod.createNestApplication<INestApplication<App>>();
  await app.init();
});
afterEach(() => app.close());

const http = () => request(app.getHttpServer());
async function as(login: string, password: string): Promise<string> {
  const res = await http().post('/auth/login').send({ login, password }).expect(200);
  return (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
}

describe('login', () => {
  it('nothing works without it, except the hello page', async () => {
    for (const path of ['/dashboard/meta', '/uploads', '/users', '/auth/me']) await http().get(path).expect(401);
    await http().get('/dashboard/meta').set('Cookie', 'hg_session=made-up').expect(401);
    await http().get('/').expect(200);
  });

  it('the cookie is hidden from scripts and only its hash is stored; the answer has no password hash', async () => {
    const res = await http().post('/auth/login').set('X-Forwarded-Proto', 'https').send({ login: ' CHU ', password: 'mat-khau-chu' }).expect(200);
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(res.body).toEqual({ id: 1, login: 'chu', name: 'Chủ', role: 'owner' });
    const token = cookie.split(';')[0].split('=')[1];
    expect([...fake.sessions.keys()]).not.toContain(token);
  });

  it('wrong password, unknown name and locked account give the same answer', async () => {
    const bodies = [];
    for (const [login, password] of [['chu', 'sai'], ['ai-do', 'sai'], ['khoa', 'mat-khau-khoa']]) bodies.push((await http().post('/auth/login').send({ login, password }).expect(401)).body);
    expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1);
  });

  it('5 wrong passwords → wait 15 minutes, even with the right one', async () => {
    const auth = app.get(AuthService);
    const t = Date.now();
    for (let i = 0; i < 5; i++) await expect(auth.login('chu', 'sai', t)).rejects.toMatchObject({ status: 401 });
    await expect(auth.login('chu', 'mat-khau-chu', t + 60_000)).rejects.toMatchObject({ status: 429 });
    await expect(auth.login('chu', 'mat-khau-chu', t + 16 * 60_000)).resolves.toMatchObject({ user: { login: 'chu' } });
  });

  it('log out, an old session and a lock all end the access', async () => {
    const cookie = await as('chu', 'mat-khau-chu');
    await http().get('/auth/me').set('Cookie', cookie).expect(200);
    await http().post('/auth/logout').set('Cookie', cookie).expect(200);
    await http().get('/auth/me').set('Cookie', cookie).expect(401);

    const second = await as('ketoan', 'mat-khau-kt');
    for (const s of fake.sessions.values()) s.expiresAt = new Date(Date.now() - 1);
    await http().get('/auth/me').set('Cookie', second).expect(401);

    const third = await as('ketoan', 'mat-khau-kt');
    fake.users[1].lockedAt = new Date();
    await http().get('/auth/me').set('Cookie', third).expect(401);
  });
});

describe('the demo link', () => {
  afterEach(() => {
    delete process.env.DEMO_LOGIN;
  });

  it('is closed unless DEMO_LOGIN names a working account', async () => {
    for (const name of [undefined, '', 'ai-do', 'khoa']) {
      if (name === undefined) delete process.env.DEMO_LOGIN;
      else process.env.DEMO_LOGIN = name;
      const res = await http().post('/auth/demo').expect(404);
      expect(res.headers['set-cookie']).toBeUndefined();
    }
    expect(fake.sessions.size).toBe(0);
  });

  it('gives that account a normal cookie, without a password', async () => {
    process.env.DEMO_LOGIN = 'chu';
    const res = await http().post('/auth/demo').send({ login: 'ketoan' }).expect(200); // what a visitor sends does not matter
    expect(res.body).toEqual({ id: 1, login: 'chu', name: 'Chủ', role: 'owner' });
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/HttpOnly/);
    await http().get('/auth/me').set('Cookie', cookie.split(';')[0]).expect(200);
  });
});

describe('kế toán', () => {
  it('sees the files of every store, like the owner', async () => {
    for (const [login, password] of [['ketoan', 'mat-khau-kt'], ['chu', 'mat-khau-chu']]) await http().get('/uploads').set('Cookie', await as(login, password)).expect(200);
    expect(fake.seen).toEqual([{}, {}]);
  });

  it('is refused every part of the settings, also to make or change an account', async () => {
    const cookie = await as('ketoan', 'mat-khau-kt');
    for (const path of ['/users', '/rules', '/sources/keys', '/photos/folders', '/reports/settings', '/assistant', '/log/status', '/log/problems', '/log/actions', '/summary/range']) await http().get(path).set('Cookie', cookie).expect(403);
    for (const path of ['/users', '/users/2/password', '/users/2/lock', '/rules', '/rules/preview', '/sources/keys', '/summary/rebuild', '/assistant/ask', '/assistant/listen', '/reports/test']) await http().post(path).set('Cookie', cookie).send({ name: 'A', role: 'owner' }).expect(403);
    for (const path of ['/users/2', '/photos/folders/1', '/reports/settings']) await http().put(path).set('Cookie', cookie).send({ name: 'A', role: 'owner' }).expect(403);
    expect(fake.users[1].role).toBe('accountant');
  });

  it('an old store manager, before the migration has run: gets nothing, never "all stores"', async () => {
    const cookie = await as('cn01', 'mat-khau-04');
    for (const path of ['/uploads', '/sales/days', '/auth/me']) await http().get(path).set('Cookie', cookie).expect(403);
    expect(fake.seen).toEqual([]);
  });
});

/** Every route of the app with who may call it. A new route is for the owner until it is added here on purpose. */
it('the routes open to others than the owner are exactly these', () => {
  type Ctor = (abstract new (...a: never[]) => unknown) & { prototype: Record<string, unknown> };
  const controllers = new Set<Ctor>();
  const walk = (m: object, done = new Set<object>()) => {
    if (done.has(m)) return;
    done.add(m);
    for (const c of (Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, m) ?? []) as Ctor[]) controllers.add(c);
    for (const i of (Reflect.getMetadata(MODULE_METADATA.IMPORTS, m) ?? []) as object[]) walk(i, done);
  };
  walk(AppModule);
  const open: Record<string, string[]> = { public: [], accountant: [] };
  let all = 0;
  for (const c of controllers) {
    for (const name of Object.getOwnPropertyNames(c.prototype)) {
      const fn = c.prototype[name] as object;
      if (typeof fn !== 'function' || !Reflect.hasMetadata(METHOD_METADATA, fn)) continue;
      all++;
      const access = (Reflect.getMetadata(ACCESS, fn) ?? Reflect.getMetadata(ACCESS, c)) as string | undefined;
      const path = [Reflect.getMetadata(PATH_METADATA, c), Reflect.getMetadata(PATH_METADATA, fn)].map((p) => String(p).replace(/^\/|\/$/g, '')).filter(Boolean).join('/');
      open[access ?? 'owner']?.push(`${RequestMethod[Reflect.getMetadata(METHOD_METADATA, fn) as number]} /${path}`);
    }
  }
  expect(all).toBeGreaterThan(45);
  expect(open.public.sort()).toEqual(['GET /', 'POST /auth/demo', 'POST /auth/login', 'POST /auth/logout', 'POST /ingest/attendance', 'POST /zalo/webhook']);
  expect(open.accountant.sort()).toEqual([
    // Kinh doanh, Khách hàng, Chi nhánh, nhân sự, Lịch nghỉ, and the two photo buttons of Duyệt sổ thu
    'GET /sales/days', 'GET /sales/compare', 'GET /sales/branch/:code', 'GET /sales/branch/:code/months', 'GET /sales/branch/:code/bills',
    'GET /customers', 'GET /customers/:id', 'GET /customers/plate/:plate', 'POST /customers', 'PUT /customers/:id', 'POST /customers/:id/bikes', 'DELETE /customers/:id',
    'POST /catalog/branches', 'PUT /catalog/branches/:id', 'DELETE /catalog/branches/:id', 'PUT /catalog/staff/:id', 'DELETE /catalog/staff/:id', 'DELETE /catalog/staff/:id/move', 'DELETE /catalog/aliases/:id',
    'POST /closures', 'PUT /closures/:id', 'DELETE /closures/:id', 'DELETE /errors/words/:word', 'PUT /photos/:id/kind', 'POST /photos/scan',
    // Bảng lương; opening a closed month again is for the owner
    'GET /payroll/:month', 'POST /payroll/preview', 'PUT /payroll/:month/lines', 'PUT /payroll/:month/rule', 'POST /payroll/:month/close',
    // Nhắn tin khách: the kế toán sets it up too (user, 28/12)
    'GET /messages', 'GET /messages/first', 'GET /messages/next', 'GET /messages/history', 'GET /messages/stops', 'POST /messages/stops', 'DELETE /messages/stops/:id',
    'POST /messages', 'PUT /messages/:id', 'POST /messages/:id/run', 'POST /messages/:id/stop', 'PUT /messages/:id/next/:customerId',
    // the daily work
    'GET /auth/me', 'GET /branches', 'GET /catalog/branches', 'GET /catalog/staff', 'GET /closures', 'GET /dashboard/branches', 'GET /dashboard/days',
    'GET /dashboard/meta', 'GET /dashboard/month', 'GET /dashboard/people', 'GET /dashboard/top-late', 'GET /errors', 'GET /errors/counts', 'GET /errors/questions', 'GET /ledger/count', 'GET /ledger/health', 'GET /ledger/pages', 'GET /ledger/pages/:id', 'GET /ledger/photos/:id', 'GET /ledger/uploads', 'GET /search',
    'GET /sources/attendance/days', 'GET /staff/:id/days', 'PUT /staff/:id/days/:date', 'DELETE /staff/:id/days/:date', 'GET /uploads', 'GET /uploads/:id', 'GET /uploads/:id/rows', 'GET /uploads/from-link', 'PATCH /errors/:id', 'POST /auth/password',
    'POST /catalog/aliases', 'POST /catalog/staff', 'POST /errors/:id/fix', 'POST /errors/ignore', 'POST /errors/words', 'POST /ledger/bills/:id/remove', 'POST /ledger/bills/:id/reopen', 'POST /ledger/lines/:id/confirm', 'POST /ledger/lines/:id/remove', 'POST /ledger/lines/:id/reopen',
    'POST /ledger/lines/confirm', 'POST /ledger/lines/remove', 'POST /ledger/pages/:id/lines', 'POST /ledger/pages/:id/untype', 'POST /ledger/photos/:id/type', 'POST /ledger/uploads', 'POST /ledger/uploads/read', 'POST /log/browser', 'POST /uploads', 'POST /uploads/from-link', 'POST /uploads/month', 'POST /uploads/preview', 'PUT /ledger/bills/:id', 'PUT /ledger/pages/:id/date',
  ].sort());
});

describe('accounts', () => {
  it('the last working owner cannot be locked or become a kế toán', async () => {
    const users = app.get(UsersService);
    await expect(users.setLocked(1, true)).rejects.toMatchObject({ status: 409 });
    await expect(users.update(1, { name: 'Chủ', role: 'accountant' })).rejects.toMatchObject({ status: 409 });
    await expect(users.setLocked(2, true)).resolves.toEqual({ id: 2, locked: true });
  });

  it('checks what is typed', () => {
    expect(parseLogin(' CN01 ')).toBe('cn01');
    for (const bad of ['ab', 'trưởng', 'a b c', '', null]) expect(() => parseLogin(bad)).toThrow();
    expect(parseUser({ name: ' Lan ', role: 'accountant', branchId: 3 })).toEqual({ name: 'Lan', role: 'accountant' }); // no store any more
    expect(parseUser({ name: 'Chủ', role: 'owner' })).toEqual({ name: 'Chủ', role: 'owner' });
    for (const bad of [{ name: 'A', role: 'manager' }, { name: '', role: 'owner' }, { name: 'A', role: 'admin' }, null]) expect(() => parseUser(bad)).toThrow();
  });

  it('passwords: only the right one, never stored as typed', async () => {
    const h = await hashPassword('mật khẩu 1');
    expect(h).not.toContain('mật');
    expect(await checkPassword('mật khẩu 1', h)).toBe(true);
    expect(await checkPassword('mật khẩu 2', h)).toBe(false);
    expect(await checkPassword('x', 'hỏng')).toBe(false);
    expect(newPassword()).toMatch(/^[a-z2-9]{10}$/);
  });
});
