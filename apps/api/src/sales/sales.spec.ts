// Doanh thu per day on fixed rows: read-only, needs the local DB. Nothing is read from or written to the tables except in the last test (read).
import 'dotenv/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SalesService, vnToday } from './sales.service.js';
import { type DayRow, daysSql, lastDaySql, type Sources, waitingSql } from './sales.sql.js';

it('the day changes at midnight in Vietnam, not in London', () => {
  expect(vnToday(Date.parse('2026-12-22T16:59:00Z'))).toBe('2026-12-22');
  expect(vnToday(Date.parse('2026-12-22T17:00:00Z'))).toBe('2026-12-23');
});

let prisma: PrismaService | undefined;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.searchParams.set('options', '-c default_transaction_read_only=on');
  process.env.DATABASE_URL = url.toString();
  prisma = new PrismaService();
  const [t] = await prisma.$queryRaw<{ ro: string }[]>`SELECT current_setting('default_transaction_read_only') AS ro`;
  if (t.ro !== 'on') prisma = undefined;
} catch {
  prisma = undefined;
}

describe.skipIf(!prisma)('doanh thu per day (read-only)', () => {
  afterAll(() => prisma?.$disconnect());
  const src: Sources = {
    branch: Prisma.sql`(SELECT * FROM (VALUES (1, 'CN01'), (2, 'CN02')) x(id, code))`,
    // 1+2: two pages of one day · 3: all waiting · 4: last month · 5: today · 6: misread, in the future · 7: day not readable · 8: nobody came
    page: Prisma.sql`(SELECT * FROM (VALUES (1, 1, '2026-12-21'::date, 11), (2, 1, '2026-12-21', NULL), (3, 2, '2026-12-22', 12), (4, 1, '2026-11-30', NULL), (5, 1, '2026-12-23', 13), (6, 1, '2027-12-21', 14), (7, 1, NULL, 15), (8, 2, '2026-12-20', 16)) x(id, branch_id, date, photo_id))`,
    line: Prisma.sql`(SELECT * FROM (VALUES (1, 1, 'confirmed', 100000, NULL::int), (2, 1, 'removed', 900000, NULL), (3, 2, 'confirmed', 50000, 20000), (4, 2, 'draft', NULL, 30000), (5, 3, 'draft', 400000, NULL),
      (6, 4, 'confirmed', 999000, NULL), (7, 5, 'confirmed', 10000, NULL), (8, 6, 'confirmed', 10000, NULL), (9, 7, 'draft', 5000, NULL)) x(id, page_id, status, cash, transfer))`,
  };
  const last = async (today: string) => (await prisma!.$queryRaw<{ lastDate: string | null }[]>(lastDaySql(today, src)))[0].lastDate;

  it('the newest day that is over and has counted money; today only when there is nothing older', async () => {
    expect(await last('2026-12-23')).toBe('2026-12-21'); // the 22nd only waits
    expect(await last('2026-11-30')).toBe('2026-11-30');
    expect(await last('2026-11-29')).toBeNull();
  });
  it('one row per branch and day with a page: confirmed is revenue, draft waits, removed is nothing', async () => {
    expect(await prisma!.$queryRaw<DayRow[]>(daysSql('2026-12-22', src))).toEqual([
      { date: '2026-12-20', code: 'CN02', revenue: 0, visits: 0, waiting: 0, sample: false },
      { date: '2026-12-21', code: 'CN01', revenue: 170_000, visits: 2, waiting: 30_000, sample: true },
      { date: '2026-12-22', code: 'CN02', revenue: 0, visits: 0, waiting: 400_000, sample: false },
    ]);
  });
  it('what waits is counted whatever its day', async () => {
    expect(await prisma!.$queryRaw(waitingSql(src))).toEqual([{ lines: 3, money: 435_000 }]);
  });
  it('the real tables answer', async () => {
    const r = await new SalesService(prisma!).days();
    expect(Array.isArray(r.days)).toBe(true);
    expect(typeof r.waiting.money).toBe('number');
  });
});
