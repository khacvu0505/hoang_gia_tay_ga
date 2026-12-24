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
const CN01 = { id: 1, code: 'CN01', name: 'Cửa hàng 1' };

/** Only the calls these tests need; `seen` keeps the filters the services asked with. */
async function fakeDb() {
  const users: Row[] = [
    { id: 1, login: 'chu', name: 'Chủ', role: 'owner', branch: null, lockedAt: null, passwordHash: await hashPassword('mat-khau-chu') },
    { id: 2, login: 'cn01', name: 'Trưởng 1', role: 'manager', branch: CN01, lockedAt: null, passwordHash: await hashPassword('mat-khau-01') },
    { id: 3, login: 'khoa', name: 'Đã khoá', role: 'owner', branch: null, lockedAt: new Date(), passwordHash: await hashPassword('mat-khau-khoa') },
    { id: 4, login: 'trong', name: 'Chưa có cửa hàng', role: 'manager', branch: null, lockedAt: null, passwordHash: await hashPassword('mat-khau-04') },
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
    expect(res.body).toEqual({ id: 1, login: 'chu', name: 'Chủ', role: 'owner', branch: null });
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

    const second = await as('cn01', 'mat-khau-01');
    for (const s of fake.sessions.values()) s.expiresAt = new Date(Date.now() - 1);
    await http().get('/auth/me').set('Cookie', second).expect(401);

    const third = await as('cn01', 'mat-khau-01');
    fake.users[1].lockedAt = new Date();
    await http().get('/auth/me').set('Cookie', third).expect(401);
  });
});

describe('trưởng cửa hàng', () => {
  it('sees only the files of their store, and is refused the owner pages', async () => {
    const cookie = await as('cn01', 'mat-khau-01');
    await http().get('/uploads?kind=attendance').set('Cookie', cookie).expect(200);
    expect(fake.seen).toEqual([{ kind: 'attendance', branchId: 1 }]);
    await http().get('/uploads/9').set('Cookie', cookie).expect(404); // a file of store 2
    for (const path of ['/users', '/rules', '/sources/keys', '/reports/settings']) await http().get(path).set('Cookie', cookie).expect(403);
    await http().delete('/errors/words/in1').set('Cookie', cookie).expect(403);
  });

  it('without a store: refused, never "all stores"', async () => {
    await http().get('/uploads').set('Cookie', await as('trong', 'mat-khau-04')).expect(403);
    expect(fake.seen).toEqual([]);
  });

  it('the owner has no limit', async () => {
    await http().get('/uploads').set('Cookie', await as('chu', 'mat-khau-chu')).expect(200);
    expect(fake.seen).toEqual([{}]);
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
  const open: Record<string, string[]> = { public: [], manager: [] };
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
  expect(open.public.sort()).toEqual(['GET /', 'POST /auth/login', 'POST /auth/logout', 'POST /ingest/attendance', 'POST /zalo/webhook']);
  expect(open.manager.sort()).toEqual([
    'GET /auth/me', 'GET /branches', 'GET /catalog/branches', 'GET /catalog/staff', 'GET /closures', 'GET /dashboard/branches', 'GET /dashboard/days',
    'GET /dashboard/meta', 'GET /dashboard/people', 'GET /dashboard/top-late', 'GET /errors', 'GET /errors/counts', 'GET /errors/questions', 'GET /ledger/count', 'GET /ledger/health', 'GET /ledger/pages', 'GET /ledger/pages/:id', 'GET /ledger/photos/:id', 'GET /ledger/uploads', 'GET /search',
    'GET /sources/attendance/days', 'GET /staff/:id/days', 'GET /uploads', 'GET /uploads/:id', 'GET /uploads/:id/rows', 'PATCH /errors/:id', 'POST /auth/password',
    'POST /catalog/aliases', 'POST /catalog/staff', 'POST /errors/:id/fix', 'POST /errors/ignore', 'POST /errors/words', 'POST /ledger/bills/:id/remove', 'POST /ledger/lines/:id/confirm', 'POST /ledger/lines/:id/remove', 'POST /ledger/lines/:id/reopen',
    'POST /ledger/lines/confirm', 'POST /ledger/lines/remove', 'POST /ledger/pages/:id/lines', 'POST /ledger/pages/:id/untype', 'POST /ledger/photos/:id/type', 'POST /ledger/uploads', 'POST /ledger/uploads/read', 'POST /log/browser', 'POST /uploads', 'POST /uploads/preview', 'PUT /ledger/bills/:id', 'PUT /ledger/pages/:id/date',
  ]);
});

describe('accounts', () => {
  it('the last working owner cannot be locked or become a manager', async () => {
    const users = app.get(UsersService);
    await expect(users.setLocked(1, true)).rejects.toMatchObject({ status: 409 });
    await expect(users.update(1, { name: 'Chủ', role: 'manager', branchId: null })).rejects.toMatchObject({ status: 409 });
    await expect(users.setLocked(2, true)).resolves.toEqual({ id: 2, locked: true });
  });

  it('checks what is typed', () => {
    expect(parseLogin(' CN01 ')).toBe('cn01');
    for (const bad of ['ab', 'trưởng', 'a b c', '', null]) expect(() => parseLogin(bad)).toThrow();
    expect(parseUser({ name: ' Lan ', role: 'manager', branchId: 3 })).toEqual({ name: 'Lan', role: 'manager', branchId: 3 });
    expect(parseUser({ name: 'Chủ', role: 'owner', branchId: 3 })).toEqual({ name: 'Chủ', role: 'owner', branchId: null });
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
