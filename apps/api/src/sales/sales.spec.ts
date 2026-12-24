// Doanh thu per day on fixed rows: read-only, needs the local DB. Nothing is read from or written to the tables except in the last test (read).
import 'dotenv/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { branchDaysSql } from './branch.sql.js';
import { barsOf, isDay, periodsTo } from './periods.js';
import { byBranch, SalesService, vnToday } from './sales.service.js';
import { type CompareRow, compareSql, type DayRow, daysSql, earlierSql, lastDaySql, type Sources, waitingSql } from './sales.sql.js';

it('the day changes at midnight in Vietnam, not in London', () => {
  expect(vnToday(Date.parse('2026-12-22T16:59:00Z'))).toBe('2026-12-22');
  expect(vnToday(Date.parse('2026-12-22T17:00:00Z'))).toBe('2026-12-23');
});

describe('which day is compared with which', () => {
  const of = (date: string) => Object.fromEntries(periodsTo(date).map((p) => [p.key, p.pairs]));
  const ends = (date: string) => Object.fromEntries(periodsTo(date).map((p) => [p.key, [p.pairs[0], p.pairs.at(-1)].map((x) => `${x!.date}~${x!.before}`)]));
  it('the same number of days, up to the same day', () => {
    expect(ends('2026-12-22')).toEqual({
      days3: ['2026-12-20~2026-12-17', '2026-12-22~2026-12-19'],
      days7: ['2026-12-16~2026-12-09', '2026-12-22~2026-12-15'],
      month: ['2026-12-01~2026-11-01', '2026-12-22~2026-11-22'],
      quarter: ['2026-10-01~2026-07-01', '2026-12-22~2026-09-21'],
      year: ['2026-01-01~2025-01-01', '2026-12-22~2025-12-22'],
    });
  });
  it('over a new year, and days the earlier period does not have', () => {
    expect(ends('2027-01-02')).toMatchObject({ days3: ['2026-12-31~2026-12-28', '2027-01-02~2026-12-30'], month: ['2027-01-01~2026-12-01', '2027-01-02~2026-12-02'], quarter: ['2027-01-01~2026-10-01', '2027-01-02~2026-10-02'] });
    expect(of('2026-12-31').month.at(-1)).toEqual({ date: '2026-12-31', before: null });
    expect(of('2027-03-31').month.filter((p) => p.before === null).map((p) => p.date)).toEqual(['2027-03-29', '2027-03-30', '2027-03-31']);
    expect(of('2028-03-01').year.slice(-2)).toEqual([{ date: '2028-02-29', before: null }, { date: '2028-03-01', before: '2027-03-01' }]);
  });
  it('the columns: per day, per 7 days of the month, per month; no column without a day before', () => {
    const [days3, , month, quarter] = periodsTo('2026-12-31').map(barsOf);
    expect(days3.bars[0]).toEqual({ from: '2026-12-29', to: '2026-12-29', beforeFrom: '2026-12-26', beforeTo: '2026-12-26' });
    expect(month.bars.map((b) => `${b.from.slice(8)}-${b.to.slice(8)}|${b.beforeTo.slice(5)}`)).toEqual(['01-07|11-07', '08-14|11-14', '15-21|11-21', '22-28|11-28', '29-30|11-30']);
    expect(month.barOfPair.at(-1)).toBe(-1);
    expect(quarter.bars.map((b) => b.from)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
  });
  it('a real day only', () => {
    expect([isDay('2028-02-29'), isDay('2026-02-29'), isDay('22/12/2026'), isDay(undefined), isDay(['2026-12-22'])]).toEqual([true, false, false, false, false]);
  });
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
      { date: '2026-12-20', code: 'CN02', revenue: 0, visits: 0, waiting: 0, drafts: 0, sample: false },
      { date: '2026-12-21', code: 'CN01', revenue: 170_000, visits: 2, waiting: 30_000, drafts: 1, sample: true },
      { date: '2026-12-22', code: 'CN02', revenue: 0, visits: 0, waiting: 400_000, drafts: 1, sample: false },
    ]);
  });
  it('the four weeks before the month come apart from it', async () => {
    expect((await prisma!.$queryRaw<DayRow[]>(earlierSql('2026-12-22', src))).map((d) => [d.date, d.code, d.revenue])).toEqual([['2026-11-30', 'CN01', 999_000]]);
  });
  it('what waits is counted whatever its day', async () => {
    expect(await prisma!.$queryRaw(waitingSql(src))).toEqual([{ lines: 3, money: 435_000 }]);
  });
  it('compared only over the days a branch has in both periods; a day that only waits is not a 0', async () => {
    // CN01: 20, 21, 22 against 17, 18, 19, with the 18th missing and the 22nd only waiting. CN02 is new: no day before.
    const own: Sources = {
      branch: src.branch,
      page: Prisma.sql`(SELECT * FROM (VALUES (1, 1, '2026-12-20'::date), (2, 1, '2026-12-21'), (3, 1, '2026-12-22'), (4, 1, '2026-12-17'), (5, 1, '2026-12-19'), (6, 2, '2026-12-22')) x(id, branch_id, date))`,
      line: Prisma.sql`(SELECT * FROM (VALUES (1, 1, 'confirmed', 100, NULL::int), (2, 1, 'confirmed', NULL, 20), (3, 2, 'confirmed', 500, NULL), (4, 3, 'draft', 900, NULL), (5, 4, 'confirmed', 80, NULL), (6, 4, 'draft', 7, NULL), (7, 5, 'confirmed', 60, NULL), (8, 6, 'confirmed', 40, NULL)) x(id, page_id, status, cash, transfer))`,
    };
    const rows = await prisma!.$queryRaw<CompareRow[]>(compareSql(periodsTo('2026-12-22'), own));
    expect(rows.filter((r) => r.key === 'days3')).toEqual([
      { key: 'days3', bar: 0, code: 'CN01', total: 120, days: 1, now: 120, before: 80, matched: 1 },
      { key: 'days3', bar: 1, code: 'CN01', total: 500, days: 1, now: 0, before: 0, matched: 0 },
      { key: 'days3', bar: 2, code: 'CN02', total: 40, days: 1, now: 0, before: 0, matched: 0 },
    ]);
    expect(byBranch(rows.filter((r) => r.key === 'days3'), 3)).toEqual([
      { code: 'CN01', total: 620, days: 2, now: 120, before: 80, matched: 1, bars: [[120, 80], [0, 0], [0, 0]] },
      { code: 'CN02', total: 40, days: 1, now: 0, before: 0, matched: 0, bars: [[0, 0], [0, 0], [0, 0]] },
    ]);
  });
  it('a page whose lines were all removed is no sổ thu: no day of 0 đ, and nothing to compare with', async () => {
    // CN01: the 22nd only has a removed page, the 21st a removed page next to a good one, the 19th is a normal day.
    const own: Sources = {
      branch: src.branch,
      page: Prisma.sql`(SELECT * FROM (VALUES (1, 1, '2026-12-22'::date, 11), (2, 1, '2026-12-21', 12), (3, 1, '2026-12-21', 13), (4, 1, '2026-12-19', 14)) x(id, branch_id, date, photo_id))`,
      line: Prisma.sql`(SELECT * FROM (VALUES (1, 1, 'removed', 900, NULL::int, NULL::text), (2, 1, 'removed', 50, NULL, NULL), (3, 2, 'removed', 700, NULL, NULL), (4, 3, 'confirmed', 700, NULL, NULL), (5, 4, 'confirmed', 80, NULL, NULL)) x(id, page_id, status, cash, transfer, work))`,
    };
    const seen = (rows: { date: string; revenue: number }[]) => rows.map((d) => [d.date, d.revenue]);
    const days = [['2026-12-19', 80], ['2026-12-21', 700]];
    expect(seen(await prisma!.$queryRaw<DayRow[]>(daysSql('2026-12-22', own)))).toEqual(days);
    expect(seen(await prisma!.$queryRaw<DayRow[]>(branchDaysSql(1, '2026-12-01', '2026-12-22', own)))).toEqual(days);
    const [cn01] = byBranch((await prisma!.$queryRaw<CompareRow[]>(compareSql(periodsTo('2026-12-22'), own))).filter((r) => r.key === 'days3'), 3);
    expect(cn01).toMatchObject({ total: 700, days: 1, now: 0, before: 0, matched: 0 }); // the 22nd is not 0 against the 80 of the 19th
  });
  it('the real tables answer', async () => {
    const periods = await new SalesService(prisma!).compare('2026-12-22');
    expect(periods.map((p) => [p.key, p.bars.length])).toEqual([['days3', 3], ['days7', 7], ['month', 4], ['quarter', 3], ['year', 12]]);
    for (const b of periods.flatMap((p) => p.branches)) expect(b.bars.reduce((a, [now, before]) => a + now - before, 0)).toBeCloseTo(b.now - b.before, 3);
    const r = await new SalesService(prisma!).days();
    expect(Array.isArray(r.days)).toBe(true);
    expect(typeof r.waiting.money).toBe('number');
  });
});
