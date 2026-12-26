// The page of one branch: days, months and hóa đơn. Read-only; the last tests need the local DB.
import 'dotenv/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BranchSalesService, monthPeriods, parseBills, parseMonth, parseRange, rangePeriods, yearOfMonths } from './branch.service.js';
import { billDaysSql, type BranchDayRow, branchDaysSql, branchMonthsSql, undatedBillsSql } from './branch.sql.js';
import { barsOf } from './periods.js';
import type { Sources } from './sales.sql.js';

describe('what is compared', () => {
  it('a month against the one before and the same one last year, the same number of days', () => {
    const ends = (to: string) => monthPeriods(to).map((p) => [p.key, `${p.pairs[0].date}~${p.pairs[0].before}`, `${p.pairs.at(-1)!.date}~${p.pairs.at(-1)!.before}`]);
    expect(ends('2026-12-22')).toEqual([['month', '2026-12-01~2026-11-01', '2026-12-22~2026-11-22'], ['year', '2026-12-01~2025-12-01', '2026-12-22~2025-12-22']]);
    expect(ends('2028-02-29')).toEqual([['month', '2028-02-01~2028-01-01', '2028-02-29~2028-01-29'], ['year', '2028-02-01~2027-02-01', '2028-02-29~null']]);
    expect(ends('2026-10-31')[0][2]).toBe('2026-10-31~null'); // September has 30 days
  });
  it('chosen days against as many days before, and the same days last year', () => {
    const ends = (from: string, to: string) => rangePeriods(from, to).map((p) => [p.pairs.length, `${p.pairs[0].date}~${p.pairs[0].before}`, `${p.pairs.at(-1)!.date}~${p.pairs.at(-1)!.before}`]);
    expect(ends('2026-12-30', '2027-01-02')).toEqual([[4, '2026-12-30~2026-12-26', '2027-01-02~2026-12-29'], [4, '2026-12-30~2025-12-30', '2027-01-02~2026-01-02']]);
    expect(ends('2028-02-29', '2028-02-29')).toEqual([[1, '2028-02-29~2028-02-28', '2028-02-29~2028-02-28'], [1, '2028-02-29~null', '2028-02-29~null']]);
  });
  it('twelve months, also over a new year', () => {
    const { bars } = barsOf(yearOfMonths('2027-01-05'));
    expect([bars.length, bars[0].from, bars.at(-1)]).toEqual([12, '2026-02-01', { from: '2027-01-01', to: '2027-01-05', beforeFrom: '2026-01-01', beforeTo: '2026-01-05' }]);
  });
});

describe('what may be asked', () => {
  it('a month', () => {
    expect([parseMonth(undefined), parseMonth('2026-02')]).toEqual([null, '2026-02']);
    for (const m of ['2026-13', '12/2026', '2026-1', ['2026-01']]) expect(() => parseMonth(m)).toThrow('Tháng không đúng');
  });
  it('some days: real, in order, at most a year', () => {
    expect([parseRange(undefined, undefined), parseRange('2026-12-20', '2026-12-20'), parseRange('2028-01-01', '2028-12-31')]).toEqual([null, { from: '2026-12-20', to: '2026-12-20' }, { from: '2028-01-01', to: '2028-12-31' }]);
    for (const [from, to] of [['2026-12-20', undefined], [undefined, '2026-12-20'], ['2026-12-21', '2026-12-20'], ['2026-02-30', '2026-03-01'], [['2026-12-20'], '2026-12-21']]) expect(() => parseRange(from, to)).toThrow('Khoảng ngày không đúng');
    expect(() => parseRange('2026-01-01', '2027-01-02')).toThrow('tối đa 366 ngày');
    expect(parseBills({ from: '2026-12-01', to: '2026-12-20', page: '2' })).toEqual({ from: '2026-12-01', to: '2026-12-20', q: '', page: 2, all: false });
    expect(() => parseBills({ from: '2026-12-01' })).toThrow('Khoảng ngày');
  });
  it('hóa đơn of a month or a day', () => {
    expect(parseBills({ month: '2028-02', q: ' 001 ' })).toEqual({ from: '2028-02-01', to: '2028-02-29', q: '001', page: 1, all: false });
    expect(parseBills({ date: '2026-12-22', month: '2026-11', page: '2', all: '1' })).toEqual({ from: '2026-12-22', to: '2026-12-22', q: '', page: 2, all: true });
    for (const q of [{}, { month: 'x' }, { date: '2026-02-30' }, { month: '2026-12', page: '0' }]) expect(() => parseBills(q)).toThrow('không đúng');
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

describe.skipIf(!prisma)('one branch (read-only)', () => {
  afterAll(() => prisma?.$disconnect());
  const src: Sources = {
    branch: Prisma.sql`(SELECT * FROM (VALUES (1, 'CN01'), (2, 'CN02')) x(id, code))`,
    // 1: a day total · 2: from a photo · 3: only waits · 4: other branch · 5: later than asked
    page: Prisma.sql`(SELECT * FROM (VALUES (1, 1, '2026-11-30'::date, NULL::int), (2, 1, '2026-12-01', 11), (3, 1, '2026-12-02', 12), (4, 2, '2026-12-01', 13), (5, 1, '2026-12-23', 14)) x(id, branch_id, date, photo_id))`,
    line: Prisma.sql`(SELECT * FROM (VALUES (1, 1, 'confirmed', 100, NULL::int, 'Số mẫu cộng cả ngày'), (2, 2, 'confirmed', 50, 20, 'Thay nhớt'), (3, 2, 'removed', 900, NULL, NULL), (4, 3, 'draft', 70, NULL, NULL), (5, 4, 'confirmed', 999, NULL, NULL), (6, 5, 'confirmed', 999, NULL, NULL)) x(id, page_id, status, cash, transfer, work))`,
  };
  it('its days only; a day total is marked, waiting money is not revenue', async () => {
    expect(await prisma!.$queryRaw<BranchDayRow[]>(branchDaysSql(1, '2026-11-01', '2026-12-22', src))).toEqual([
      { date: '2026-11-30', code: 'CN01', revenue: 100, visits: 1, waiting: 0, drafts: 0, sample: true, whole: true },
      { date: '2026-12-01', code: 'CN01', revenue: 70, visits: 1, waiting: 0, drafts: 0, sample: false, whole: false },
      { date: '2026-12-02', code: 'CN01', revenue: 0, visits: 0, waiting: 70, drafts: 1, sample: false, whole: false },
    ]);
  });
  it('its months, up to the newest day that is over', async () => {
    expect(await prisma!.$queryRaw(branchMonthsSql(1, '2026-12-22', src))).toEqual([{ month: '2026-11', revenue: 100, days: 1 }, { month: '2026-12', revenue: 70, days: 1 }]);
  });
  it('hóa đơn: approved ones are under the day of their sổ thu, the others under the day on the paper', async () => {
    const bills = {
      ...src,
      // 1, 2: approved, misread or unread day · 3: its line still waits · 4: no line · 5: no day at all · 6: removed · 7: other branch
      bill: Prisma.sql`(SELECT * FROM (VALUES (1, 1, 2, 'confirmed', '2026-01-21'::date, '049', '10002', NULL, 'Anh Mẫu'), (2, 1, 2, 'confirmed', NULL, '045', '10007', NULL, NULL), (3, 1, 4, 'draft', '2026-12-05', '051', NULL, '0900000001', NULL), (4, 1, NULL::int, 'draft', '2026-01-21', '052', NULL, NULL, NULL), (5, 1, NULL, 'draft', NULL, '053', NULL, NULL, NULL), (6, 1, 2, 'removed', '2026-12-01', '054', NULL, NULL, NULL), (7, 2, 5, 'confirmed', '2026-12-01', '055', NULL, NULL, NULL)) x(id, branch_id, line_id, status, date, serial, plate, phone, customer_name))`,
    };
    const ask = async (from: string, to: string, q = '') => (await prisma!.$queryRaw<{ id: number; date: string }[]>(billDaysSql(1, { from, to, q }, bills))).map((b) => `${b.id} ${b.date}`);
    expect(await ask('2026-12-01', '2026-12-31')).toEqual(['3 2026-12-05', '1 2026-12-01', '2 2026-12-01']);
    expect(await ask('2026-01-01', '2026-01-31')).toEqual(['4 2026-01-21']);
    expect([await ask('2026-12-01', '2026-12-31', '100.02'), await ask('2026-12-01', '2026-12-31', 'anh'), await ask('2026-12-01', '2026-12-31', '%')]).toEqual([['1 2026-12-01'], ['1 2026-12-01'], []]);
    expect(await prisma!.$queryRaw(undatedBillsSql(1, bills))).toEqual([{ n: 1 }]);
  });
  it('the real tables: the month adds up in all three places, and hóa đơn come in pages', async () => {
    const s = new BranchSalesService(prisma!);
    await expect(s.month('nope', null)).rejects.toThrow('Không tìm thấy chi nhánh');
    const b = await prisma!.branch.findFirst({ where: { code: 'CN02' } });
    if (!b) return;
    const m = await s.month('CN02', null);
    if (!m.month) return;
    await expect(s.month('CN02', '2099-01')).rejects.toThrow('chưa có số liệu');
    const sum = m.days.reduce((a, d) => a + d.revenue, 0);
    const { months } = await s.months('CN02');
    expect(months).toHaveLength(12);
    expect(months.at(-1)!.total ?? 0).toBeCloseTo(sum, 0);
    expect(m.compare[0].branches[0]?.total ?? 0).toBeCloseTo(sum, 0);
    // The same days chosen by hand give the same money.
    const r = await s.range('CN02', { from: m.from!, to: m.to! });
    expect([r.month, r.days, r.compare[1].branches]).toEqual([null, m.days, m.compare[1].branches]);
    await expect(s.range('CN02', { from: m.from!, to: '2099-01-01' })).rejects.toThrow('Mới có số liệu đến ngày');
    const ask = parseBills({ month: m.month });
    const [one, all] = [await s.bills('CN02', ask), await s.bills('CN02', { ...ask, all: true })];
    expect(one.bills.length).toBe(Math.min(20, one.total));
    expect(all.bills.length).toBe(one.total);
    const wanted = all.bills.find((x) => x.plate);
    if (wanted) expect((await s.bills('CN02', { ...ask, all: true, q: wanted.plate! })).bills.map((x) => x.id)).toContain(wanted.id);
  });
});
