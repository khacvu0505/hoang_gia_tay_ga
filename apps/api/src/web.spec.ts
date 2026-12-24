import 'reflect-metadata';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { serveWeb } from './web.js';

@Controller()
class Api {
  @Get()
  hello() {
    return 'Hello World!';
  }
  @Get('sales')
  sales(@Query('day') day: string) {
    return { day };
  }
  @Post('sales')
  save(@Body() body: unknown) {
    return body;
  }
}

const make = async () => (await Test.createTestingModule({ controllers: [Api] }).compile()).createNestApplication<NestExpressApplication>({ logger: false });

it('web pages and API on one address', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-web-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<p>trang web</p>');
  writeFileSync(join(dir, 'assets/a-123.js'), '1');
  const app = await make();
  serveWeb(app, dir);
  await app.init();
  const http = request(app.getHttpServer());
  try {
    const page = await http.get('/').expect(200, '<p>trang web</p>');
    expect(page.headers['cache-control']).toBe('no-cache');
    expect((await http.get('/assets/a-123.js').expect(200)).headers['cache-control']).toContain('immutable');
    await http.get('/api/sales?day=24').expect(200, { day: '24' });
    await http.get('/sales?day=24').expect(200, { day: '24' });
    await http.post('/api/sales').send({ a: 1 }).expect(201, { a: 1 });
    await http.get('/api/').expect(200, '<p>trang web</p>'); // nothing of its own there
    await http.get('/api/nothing').expect(404);
    await http.get('/../package.json').expect(404);
    await http.get('/%2e%2e/package.json').expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
  } finally {
    await app.close();
    rmSync(dir, { recursive: true });
  }
});

it('does not start without a built web', async () => {
  const app = await make();
  expect(() => serveWeb(app, '/no/such/place')).toThrow('the web is not built');
  await app.close();
});
