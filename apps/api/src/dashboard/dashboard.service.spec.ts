// Runs the real queries on the local database over a READ-ONLY session (Postgres refuses any write).
// Checks the numbers agree with each other. Skipped when Postgres or the summary is empty.
// SEED_CHECK=1 also compares with packages/seed/out/expected.json (only valid on untouched seed data, rule 07:30).
import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { branchOn, staffOn } from '../catalog/branch-on.js';
import { DashboardService, fold, type StaffDayRow, staffDaysSql } from './dashboard.service.js';

describe('fold', () => {
  it('drops Vietnamese accents and case', () => {
    expect(fold('  Nguyễn Văn Đức ')).toBe('nguyen van duc');
    expect(fold('NV001')).toBe('nv001');
  });
});

let prisma: PrismaService | undefined;
let meta: { firstDate: string; lastDate: string } | null = null;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.searchParams.set('options', '-c default_transaction_read_only=on');
  process.env.DATABASE_URL = url.toString();
  prisma = new PrismaService();
  const [ro] = await prisma.$queryRaw<{ v: string }[]>`SELECT current_setting('default_transaction_read_only') AS v`;
  if (ro.v !== 'on') throw new Error('session is not read-only');
  meta = await new DashboardService(prisma).meta();
} catch {
  prisma = undefined;
}

describe.skipIf(!prisma || !meta)('DashboardService on the local summary (read-only)', () => {
  const dash = () => new DashboardService(prisma!);
  afterAll(() => prisma?.$disconnect());

  it('the branch of a day: the query and the code agree, and every person who works is counted at one branch', async () => {
    const people = await prisma!.staff.findMany({ select: { id: true, branchId: true, moves: { select: { date: true, fromBranchId: true } } } });
    for (const day of [meta!.firstDate, meta!.lastDate, '2099-01-01']) {
      const rows = await prisma!.$queryRaw<{ id: number; branch_id: number }[]>`SELECT s.id, s.branch_id FROM ${staffOn(day)} s ORDER BY s.id`;
      expect(rows).toEqual(people.map((p) => ({ id: p.id, branch_id: branchOn({ branch: p.branchId, moves: p.moves.map((m) => ({ date: m.date, fromBranch: m.fromBranchId })) }, day).now })).sort((a, b) => a.id - b.id));
    }
    const branches = await dash().branches();
    expect(branches.length).toBe(await prisma!.branch.count());
    const [{ n }] = await prisma!.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM core.staff WHERE end_date IS NULL OR end_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
    expect(branches.reduce((t, b) => t + b.staffCount, 0)).toBe(n);
  });
  it('most late of one brand: cut to the limit after the brand, so nobody of a small brand is lost', async () => {
    const { firstDate, lastDate } = meta!;
    const everyone = await prisma!.$queryRaw<{ brand: string; n: number }[]>`
      SELECT split_part(b.name, ' · ', 1) AS brand, count(DISTINCT a.staff_id)::int AS n FROM mart.daily_attendance a JOIN core.branch b ON b.id = a.branch_id
      WHERE a.status = 'late' AND a.date BETWEEN ${firstDate}::date AND ${lastDate}::date GROUP BY 1`;
    for (const { brand, n } of everyone) {
      const top = await dash().topLate(firstDate, lastDate, 5, undefined, brand);
      expect(top.length).toBe(Math.min(5, n));
      expect(top.every((t) => t.branchName.split(' · ')[0] === brand)).toBe(true);
    }
  });
  it('one brand: only the branches whose name starts with it', async () => {
    const day = meta!.lastDate;
    const all = await dash().branchDay(day);
    const brand = all[0].name.split(' · ')[0];
    const [d] = await dash().days(day, day, undefined, brand);
    expect(d.present).toBe(all.filter((b) => b.name.split(' · ')[0] === brand && b.sourceStatus !== 'missing').reduce((a, b) => a + b.present, 0));
    expect(await dash().days(day, day, undefined, "x' OR 1=1")).toEqual([]);
  });
  it('one person: no punch while the branch has not sent its file is "no_data", not absent', async () => {
    const attendance = Prisma.sql`(SELECT * FROM (VALUES (7, 1, '2026-12-18'::date, 'absent', NULL::timestamptz), (7, 1, '2026-12-19', 'absent', NULL), (7, 1, '2026-12-20', 'late', '2026-12-20 07:45+07')) x(staff_id, branch_id, date, status, first_in)
      CROSS JOIN (SELECT NULL::timestamptz AS last_out, 0 AS late_min, 0 AS early_min, false AS missing_out) r)`;
    // 18: the branch sent nothing · 19: it did, the person did not come · 20: only this person has a punch, made at another branch
    const branch = Prisma.sql`(SELECT * FROM (VALUES (1, '2026-12-18'::date, 'missing'), (1, '2026-12-19', 'received'), (1, '2026-12-20', 'missing')) x(branch_id, date, source_status))`;
    const mark = Prisma.sql`(SELECT 7 AS staff_id, '2026-12-20'::date AS date, 'off' AS kind, 1 AS branch_id, NULL::text AS choice)`;
    const punch = Prisma.sql`(SELECT 7 AS staff_id, 10 AS branch_id, '2026-12-20 07:45+07'::timestamptz AS punch_at)`;
    const name = Prisma.sql`(SELECT * FROM (VALUES (1, 'CN01'), (10, 'CN10')) x(id, code))`;
    const rows = await prisma!.$queryRaw<StaffDayRow[]>(staffDaysSql(7, '2026-12-01', '2026-12-31', { attendance, branch, mark, punch, name }));
    expect(rows.map((r) => r.at)).toEqual(['CN10', null, null]);
    expect(rows.map((r) => [r.date, r.status, r.mark, r.firstIn])).toEqual([['2026-12-20', 'late', 'off', '07:45'], ['2026-12-19', 'absent', null, null], ['2026-12-18', 'no_data', null, null]]);
    expect(rows.map((r) => [r.home, r.edited, r.canBeAbsent])).toEqual([['CN01', false, false], ['CN01', false, true], ['CN01', false, false]]); // 20: punched · 18: nobody knows
    // somebody chose: the sheet says the own branch, so the punch at CN10 is no help there; the punches → the sheet says nothing
    const chosen = async (kind: string, choice: string) => {
      const m = Prisma.sql`(SELECT 7 AS staff_id, '2026-12-20'::date AS date, ${kind}::text AS kind, 1 AS branch_id, ${choice}::text AS choice)`;
      const [r] = await prisma!.$queryRaw<StaffDayRow[]>(staffDaysSql(7, '2026-12-20', '2026-12-20', { attendance, branch, mark: m, punch, name }));
      return [r.at, r.mark];
    };
    expect(await chosen('full', 'sheet')).toEqual([null, 'full']);
    expect(await chosen('full', 'fixed')).toEqual([null, 'full']);
    expect(await chosen('off', 'machine')).toEqual(['CN10', null]);
  });
  it('every day: totals = sum of branches = people list', async () => {
    const days = await dash().days(meta!.firstDate, meta!.lastDate);
    expect(days.length).toBeGreaterThan(0);
    for (const d of days) {
      const br = await dash().branchDay(d.date);
      const sum = (k: 'staffTotal' | 'present' | 'late' | 'absent' | 'early' | 'missingOut') => br.reduce((a, b) => a + (b.sourceStatus !== 'missing' ? b[k] : k === 'absent' ? 0 : b[k === 'staffTotal' ? 'present' : k]), 0); // not sent = only the people known from elsewhere
      expect({ staff: d.staffTotal, present: d.present, late: d.late, absent: d.absent, early: d.early, mo: d.missingOut }).toEqual({
        staff: sum('staffTotal'), present: sum('present'), late: sum('late'), absent: sum('absent'), early: sum('early'), mo: sum('missingOut'),
      });
      const people = await dash().people(d.date);
      expect(people).toHaveLength(d.staffTotal + d.off);
      expect(people.filter((p) => p.status === 'late')).toHaveLength(d.late);
      expect(d.present + d.absent).toBe(d.staffTotal);
    }
  });

  it('the month: the people of the report add up to its days, and its branches to the whole', async () => {
    const month = meta!.lastDate.slice(0, 7);
    const all = await dash().month(month);
    const days = (await dash().days(meta!.firstDate, meta!.lastDate)).filter((d) => d.date.startsWith(month));
    const sum = <K extends string>(rows: Record<K, number>[], k: K) => rows.reduce((a, r) => a + r[k], 0);
    expect(sum(all.people, 'work') + sum(all.people, 'half') / 2).toBe(sum(days, 'present'));
    expect({ late: sum(all.people, 'late'), absent: sum(all.people, 'absent'), off: sum(all.people, 'off') }).toEqual({ late: sum(days, 'late'), absent: sum(days, 'absent'), off: sum(days, 'off') });
    expect(all.emptyDays.some((d) => days.some((x) => x.date === d && x.staffTotal > 0))).toBe(false);
    let work = 0;
    for (const b of await dash().branches()) work += sum((await dash().month(month, b.id)).people, 'work');
    expect(work).toBe(sum(all.people, 'work'));
  });

  it('people filters by branch and status; late come first', async () => {
    const date = meta!.lastDate;
    const [b] = await dash().branchDay(date);
    const inBranch = await dash().people(date, b.branchId);
    expect(inBranch).toHaveLength(b.staffTotal + b.off);
    expect(inBranch.every((p) => p.branchCode === b.code)).toBe(true);
    const absent = await dash().people(date, undefined, 'absent');
    expect(absent.every((p) => p.status === 'absent' && p.firstIn === null)).toBe(true);
    const all = await dash().people(date);
    const firstNonLate = all.findIndex((p) => p.status !== 'late');
    expect(all.slice(firstNonLate).some((p) => p.status === 'late')).toBe(false);
  });

  it('top late is sorted and matches the late days', async () => {
    const top = await dash().topLate(meta!.firstDate, meta!.lastDate, 50);
    for (let i = 1; i < top.length; i++) expect(top[i - 1].lateDays).toBeGreaterThanOrEqual(top[i].lateDays);
    if (top.length < 50) {
      // Not cut off: the list holds every late day.
      const days = await dash().days(meta!.firstDate, meta!.lastDate);
      expect(top.reduce((a, t) => a + t.lateDays, 0)).toBe(days.reduce((a, d) => a + d.late, 0));
    } else {
      // Cut off at 50 (more people were late): check the first and the last against their own history.
      for (const t of [top[0], top[top.length - 1]]) {
        const hist = await dash().staffDays(t.staffId, meta!.firstDate, meta!.lastDate);
        expect(hist.days.filter((d) => d.status === 'late').length).toBe(t.lateDays);
      }
    }
  });

  it('search finds "Võ Hữu Châu" however it is typed, also with loose accents (some keyboards)', async () => {
    const staff = ['Võ Hữu Châu', 'Đặng Thị Phượng'].map((name, i) => ({ id: i + 1, code: `NV0${i}`, name, branch: { code: 'CN01' }, moves: [] }));
    const fake = new DashboardService({ staff: { findMany: async () => staff }, branch: { findMany: async () => [] } } as unknown as PrismaService);
    const names = async (q: string) => (await fake.search(q)).staff.map((s) => s.name);
    for (const q of ['Châu', 'châu', 'chau', 'CHAU', 'Chau', 'CHÂU', ' chau ', 'Châu'.normalize('NFD'), 'vo huu chau']) expect(await names(q), q).toEqual(['Võ Hữu Châu']);
    for (const q of ['dang', 'ĐẶNG', 'phuong']) expect(await names(q), q).toEqual(['Đặng Thị Phượng']);
  });

  it('search ignores accents; staff history has one row per work day', async () => {
    const all = await prisma!.staff.findMany({ select: { id: true, code: true, name: true } });
    const someone = all[0];
    const plain = fold(someone.name).split(' ').slice(-1)[0];
    const found = await dash().search(plain);
    expect(found.staff.some((s) => s.id === someone.id)).toBe(true);
    expect((await dash().search(someone.code.toLowerCase())).staff.map((s) => s.code)).toContain(someone.code);
    expect(await dash().search('   ')).toEqual({ staff: [], branches: [] });

    const hist = await dash().staffDays(someone.id, meta!.firstDate, meta!.lastDate);
    const days = await dash().days(meta!.firstDate, meta!.lastDate);
    expect(hist.days).toHaveLength(days.length);
  });

  const expectedPath = '../../packages/seed/out/expected.json';
  it.skipIf(process.env.SEED_CHECK !== '1' || !existsSync(expectedPath))('matches the seed answer key (SEED_CHECK=1)', async () => {
    const exp = JSON.parse(readFileSync(expectedPath, 'utf8')) as {
      files: Record<string, { truth: { date: string; status: string; early: boolean; missingOut: boolean }[] }>;
    };
    const truth = Object.values(exp.files).flatMap((f) => f.truth);
    const days = await dash().days(meta!.firstDate, meta!.lastDate);
    for (const d of days) {
      const t = truth.filter((x) => x.date === d.date);
      expect({ date: d.date, late: d.late, absent: d.absent, early: d.early, mo: d.missingOut }).toEqual({
        date: d.date,
        late: t.filter((x) => x.status === 'late').length,
        absent: t.filter((x) => x.status === 'absent').length,
        early: t.filter((x) => x.early).length,
        mo: t.filter((x) => x.missingOut).length,
      });
    }
  });
});
