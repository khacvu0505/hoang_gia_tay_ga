// Nhật ký hệ thống through real HTTP routes, with a fake database that keeps what is written.
import 'reflect-metadata';
import { Logger, ServiceUnavailableException, type INestApplication } from '@nestjs/common';
import { METHOD_METADATA, MODULE_METADATA } from '@nestjs/common/constants.js';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../app.module.js';
import { AssistantService } from '../assistant/assistant.service.js';
import { hashPassword } from '../auth/password.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramGroups } from '../telegram/telegram.groups.js';
import { ACTIONS, changesOf, MAY_BE_SLOW, NOT_LOGGED } from './actions.js';
import { routeOf } from './log.http.js';
import { LogReader, parseFilter } from './log.reader.js';
import { LogService, MAX_PROBLEMS_A_MINUTE } from './log.service.js';
import { codeOf, mask, reasonOf, stackOf } from './mask.js';

type Row = Record<string, unknown>;
const users: Row[] = [];
let rows: Row[] = [];
let broken = false; // the log table cannot be written
let app: INestApplication<App>;

const db = {
  appUser: {
    findUnique: async ({ where }: { where: Row }) => structuredClone(users.find((u) => u.login === where.login || u.id === where.id) ?? null),
    count: async () => 1,
    findMany: async () => { throw new TypeError("Cannot read properties of undefined (reading 'code')"); },
    update: async () => ({}),
    updateMany: async ({ where, data }: { where: Row; data: Row }) => (Object.assign(users.find((u) => u.id === where.id)!, data), { count: 1 }),
  },
  session: {
    findUnique: async () => ({ expiresAt: new Date(Date.now() + 1e6), user: { ...users[0], lockedAt: null } }),
    create: async () => ({}),
    deleteMany: async () => ({}),
  },
  branch: { findUnique: async () => ({ code: 'CN01' }) },
  customer: { findUnique: async () => ({ phone: '0901234567' }), updateMany: async () => ({ count: 1 }) },
  logEntry: {
    create: async ({ data }: { data: Row }) => {
      if (broken) throw new Error('relation "ops.log" does not exist');
      rows.push(data);
      return { id: rows.length };
    },
    deleteMany: async () => ({ count: 0 }),
  },
  $executeRaw: async () => 0,
  $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
};

const quiet = () => { for (const m of ['error', 'warn'] as const) vi.spyOn(Logger.prototype, m).mockImplementation(() => {}); };
beforeEach(async () => {
  quiet();
  rows = [];
  broken = false;
  const hash = await hashPassword('mat-khau-chu');
  users.splice(0, users.length, { id: 1, login: 'chu', name: 'Chủ', role: 'owner', lockedAt: null, passwordHash: hash }, { id: 2, login: 'cn01', name: 'Lan', role: 'accountant', lockedAt: null, passwordHash: hash });
  const mod = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PrismaService).useValue(db).compile();
  app = mod.createNestApplication<INestApplication<App>>();
  await app.init();
});
afterEach(async () => {
  await app.close();
  vi.restoreAllMocks();
});
const call = (method: 'get' | 'post' | 'put' | 'delete', path: string) => request(app.getHttpServer())[method](path).set('Cookie', 'hg_session=x').set('X-Page', 'catalog');
const written = (n: number) => vi.waitFor(() => (expect(rows).toHaveLength(n), rows));

describe('what may be written', () => {
  it('phones and plates are cut, secrets are gone', () => {
    expect(mask('gọi 0901234567 hoặc +84 901 234 567')).toBe('gọi 090****567 hoặc 849****567');
    expect(mask('xe 59X1-123.45, 59x1 2345')).toBe('xe 59X1-***, 59x1-***');
    expect(mask('/customers/plate/10002')).toBe('/customers/plate/***');
    expect(mask('postgres://me:secret@db:5432/x')).toBe('postgres://***@db:5432/x');
    expect(mask('Bearer abc.def key sk-proj-abcdefghijklmnop https://x/y?key=AIzaXYZ&a=1')).toBe('Bearer *** key sk-*** https://x/y?key=***&a=1');
    expect(mask('Key (phone, name)=(0901234567, Lan) already exists.')).toBe('Key (phone, name)=(…) already exists.');
    expect(mask(`Unexpected token 'N', "Nguyen Van" is not valid JSON`)).toBe(`Unexpected token 'N', … is not valid JSON`);
    expect(mask('ngày 2026-12-24 lúc 07:30, 1.250.000 đồng')).toBe('ngày 2026-12-24 lúc 07:30, 1.250.000 đồng');
  });
  it('the reason and the place, without the code around it', () => {
    expect(reasonOf(new Error('\nInvalid `prisma.staff.create()` invocation in\n/Users/x/a.ts:1:2\n\n→ 1 create({ name: "Lan" })\nUnique constraint failed on the fields: (`code`)'))).toBe('prisma.staff.create(): Unique constraint failed on the fields: (`code`)');
    expect(reasonOf(new Error('', { cause: new Error('connect ECONNREFUSED 127.0.0.1:5432') }))).toContain('ECONNREFUSED');
    expect(stackOf('Error: Lan\n    at a (/Users/x/y/apps/api/src/a.ts:1:2)\n    at b (/Users/x/node_modules/z.js:1:2)\n    at node:internal/c:1')).toEqual(['at a (apps/api/src/a.ts:1:2)']);
  });
  it('the same problem has the same code; ids do not matter', () => {
    expect(codeOf('error', 'GET /x', 'staff 12 is gone')).toBe(codeOf('error', 'GET /x', 'staff 345 is gone'));
    expect(codeOf('error', 'GET /x', 'a')).not.toBe(codeOf('error', 'GET /y', 'a'));
    expect(codeOf('a')).toMatch(/^HG-[2-9A-HJ-NP-Z]{4}$/);
  });
});

it('every route that is not a GET has its sentence, or is left out on purpose', () => {
  type Ctor = (abstract new (...a: never[]) => unknown) & { prototype: Record<string, unknown> };
  const all = new Set<string>();
  const walk = (m: object, seen: Set<object>) => {
    if (seen.has(m)) return;
    seen.add(m);
    for (const c of (Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, m) ?? []) as Ctor[]) {
      for (const n of Object.getOwnPropertyNames(c.prototype)) {
        const f = c.prototype[n] as object;
        if (typeof f === 'function' && Reflect.hasMetadata(METHOD_METADATA, f)) all.add(routeOf(c, f));
      }
    }
    for (const i of (Reflect.getMetadata(MODULE_METADATA.IMPORTS, m) ?? []) as object[]) walk(i, seen);
  };
  walk(AppModule, new Set());
  expect([...Object.keys(ACTIONS), ...NOT_LOGGED].sort()).toEqual([...all].filter((r) => !r.startsWith('GET ')).sort());
  expect(MAY_BE_SLOW.filter((r) => !all.has(r))).toEqual([]);
});

describe('errors', () => {
  it('the person gets a code, the log has the reason, and the search text is not in it', async () => {
    const res = await call('get', '/users?q=0901234567').expect(500);
    const { code, message } = res.body as { code: string; message: string };
    expect(message).toBe(`Có lỗi, chưa làm được. Hãy thử lại; nếu vẫn lỗi, gửi mã ${code} cho kỹ thuật.`);
    const [row] = await written(1);
    expect(row).toMatchObject({ kind: 'error', code, who: 'chu', page: 'catalog', route: 'GET /users', path: '/users', status: 500, text: "Cannot read properties of undefined (reading 'code')" });
    expect(((row.detail as { stack: string[] }).stack).length).toBeGreaterThan(0);
    expect(((await call('get', '/users').expect(500)).body as { code: string }).code).toBe(code);
  });
  it('a refusal is not a problem; words of ours are kept', async () => {
    await call('get', '/users/abc').expect(404);
    await call('post', '/users').send({ login: 'x' }).expect(400);
    vi.spyOn(app.get(AssistantService), 'ask').mockRejectedValue(new ServiceUnavailableException('Trợ lý chưa trả lời được.'));
    expect(((await call('post', '/assistant/ask').send({ question: 'Doanh thu hôm nay?' }).expect(503)).body as Row).message).toBe('Trợ lý chưa trả lời được.');
    expect((await written(1))[0]).toMatchObject({ status: 503, route: 'POST /assistant/ask' });
  });
  it('a storm does not fill the database, and a clock that fails every minute is one line', async () => {
    const logs = app.get(LogService);
    for (let i = 0; i < 5; i++) logs.problem('job', new Error('away'), { route: 'Ảnh Telegram' });
    await written(1);
    for (let i = 0; i < 200; i++) logs.problem('error', new Error('x'), { route: 'GET /x' });
    await written(MAX_PROBLEMS_A_MINUTE);
  });
  it('a page that crashed in the browser', async () => {
    const res = await call('post', '/log/browser').set('User-Agent', 'iPhone').send({ text: 'x is not a function', stack: 'TypeError\n at Sales (/assets/a.js:1:2)', page: 'sales' }).expect(200);
    expect((await written(1))[0]).toMatchObject({ kind: 'browser', code: (res.body as Row).code, page: 'sales', who: 'chu', detail: { agent: 'iPhone' } });
    for (let i = 0; i < 19; i++) await call('post', '/log/browser').send({ text: 'x', page: '#/<b>' }).expect(200);
    await call('post', '/log/browser').send({ text: 'x' }).expect(429);
  });
});

describe('actions', () => {
  it('who did what, with the old and the new value', async () => {
    await call('post', '/users/2/lock').send({ locked: true }).expect(200);
    expect((await written(1))[0]).toMatchObject({ kind: 'action', who: 'chu', text: 'khóa tài khoản cn01: Khóa không → có', detail: { changes: [{ what: 'Khóa', from: 'không', to: 'có' }] } });
  });
  it('a new password and the phone of a customer never get in', async () => {
    const { password } = (await call('post', '/users/2/password').expect(200)).body as { password: string };
    await call('put', '/customers/3').send({ name: 'Nguyễn Thị Lan' }).expect(200);
    const all = JSON.stringify(await written(2));
    for (const secret of [password, 'Nguyễn', '0901234567']) expect(all).not.toContain(secret);
    expect(rows.map((r) => r.text)).toEqual(['đặt lại mật khẩu của cn01', 'đổi tên khách 090****567']);
  });
  it('login: a normal one is not written; a wrong try is seen, but not what was typed when that is no account', async () => {
    const login = (login: string, password: string) => request(app.getHttpServer()).post('/auth/login').send({ login, password });
    await login('chu', 'sai').expect(401);
    await login('mat-khau-that', 'chu').expect(401);
    await login('chu', 'mat-khau-chu').expect(200);
    await written(2);
    // They are saved after the answer, so the order may differ.
    expect(new Set(rows.map((r) => `${String(r.who)} ${String(r.status)} ${String(r.text)}`))).toEqual(new Set(['chu 401 đăng nhập không được', 'null 401 đăng nhập không được (tên không có trong hệ thống)']));
    expect(JSON.stringify(rows)).not.toContain('mat-khau');
  });
  it('when the log cannot be written, the work goes on', async () => {
    broken = true;
    await call('post', '/users/2/lock').send({ locked: true }).expect(200);
    await call('get', '/users').expect(500);
    expect(rows).toEqual([]);
  });
  it('compares only what is different', () => {
    expect(changesOf({ a: '1', b: '2' }, { a: '1', b: null })).toEqual([{ what: 'b', from: '2', to: null }]);
    expect(changesOf(null, { a: '1', b: null })).toEqual([{ what: 'a', from: null, to: '1' }]);
  });
});

it('one part that cannot be asked does not hide the others', async () => {
  vi.spyOn(app.get(TelegramGroups), 'health').mockRejectedValue(new Error('away'));
  const s = await app.get(LogReader).status();
  expect(s.map((x) => x.name)).toEqual(['Database', 'Ảnh Telegram', 'Đọc ảnh (OpenAI)', 'Zalo', 'Máy chủ']);
  expect(s.find((x) => x.name === 'Ảnh Telegram')!.state).toBe('bad');
  expect(s.at(-1)!.state).toBe('ok');
});

it('checks the filters', () => {
  expect(parseFilter('cn01', '2026-12-24')).toEqual({ who: 'cn01', day: '2026-12-24' });
  expect(parseFilter('', undefined)).toEqual({ who: undefined, day: undefined });
  for (const bad of ['24/12', '2026-13-40', ['a']]) expect(() => parseFilter(undefined, bad)).toThrow();
});
