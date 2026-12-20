// Hand-checked cases for the summary SQL. Inputs are VALUES lists, not tables, and every query runs in a
// READ ONLY transaction: these tests never write to the database. Skipped when Postgres is not reachable.
import 'dotenv/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { attendanceSelect, branchSelect, type Range, type Sources } from './daily.sql.js';

type Punch = [staffId: number, branchId: number, at: string, type: 'in' | 'out'];
type Rule = [branchId: number | null, lateAfter: string, graceMin: number, earlyBefore: string, validFrom: string, validTo: string | null];

const values = (rows: Prisma.Sql[], cols: string, empty: string) =>
  rows.length ? Prisma.sql`SELECT * FROM (VALUES ${Prisma.join(rows)}) AS t(${Prisma.raw(cols)})` : Prisma.raw(empty);

function sources(staff: [number, number][], branches: number[], punches: Punch[], rules: Rule[]): Sources {
  return {
    staff: values(staff.map(([id, b]) => Prisma.sql`(${id}::int, ${b}::int)`), 'id, branch_id', 'SELECT 0 AS id, 0 AS branch_id WHERE false'),
    branch: values(branches.map((id) => Prisma.sql`(${id}::int)`), 'id', 'SELECT 0 AS id WHERE false'),
    punch: values(
      punches.map(([s, b, at, t]) => Prisma.sql`(${s}::int, ${b}::int, ${at}::timestamptz, ${t}::text)`),
      'staff_id, branch_id, punch_at, type',
      "SELECT 0 AS staff_id, 0 AS branch_id, now() AS punch_at, '' AS type WHERE false",
    ),
    rule: values(
      rules.map(([b, la, g, eb, vf, vt]) => Prisma.sql`(${b}::int, ${la}::text, ${g}::int, ${eb}::text, ${vf}::date, ${vt}::date)`),
      'branch_id, late_after, grace_min, early_before, valid_from, valid_to',
      'SELECT NULL::int AS branch_id WHERE false',
    ),
  };
}

let prisma: PrismaService | undefined;
try {
  prisma = new PrismaService();
  await prisma.$queryRaw`SELECT 1`;
} catch {
  prisma = undefined;
}

async function readOnly<T>(sql: Prisma.Sql): Promise<T[]> {
  return prisma!.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    return tx.$queryRaw<T[]>(sql);
  });
}

type Att = { date: Date; staff_id: number; branch_id: number; status: string; late_min: number; early_min: number; missing_out: boolean };
type Br = { date: Date; branch_id: number; staff_total: number; present: number; late: number; absent: number; early: number; missing_out: number; source_status: string };
const day = (d: Date) => d.toISOString().slice(0, 10);

// Sun 2026-12-06 (one punch), Mon 07, Tue 08; Wed 09 has no punch at all (closed, e.g. a holiday). Times are +07.
const SRC = sources(
  [
    [1, 10], [2, 10], [3, 10], [4, 10], [5, 10], [9, 10],
    [6, 20], [7, 20],
    [8, 30],
  ],
  [10, 20, 30, 40],
  [
    [1, 10, '2026-12-07 07:30:00+07', 'in'], [1, 10, '2026-12-07 17:30:00+07', 'out'],
    [2, 10, '2026-12-07 07:30:01+07', 'in'], [2, 10, '2026-12-07 17:29:59+07', 'out'],
    // 3: nothing → absent
    [4, 10, '2026-12-07 07:00:00+07', 'in'],
    [5, 10, '2026-12-07 07:10:00+07', 'in'], [5, 10, '2026-12-07 07:40:00+07', 'in'],
    [5, 10, '2026-12-07 17:00:00+07', 'out'], [5, 10, '2026-12-07 18:00:00+07', 'out'],
    [9, 10, '2026-12-06T23:50:00Z', 'in'], [9, 10, '2026-12-07 17:45:00+07', 'out'], // 06:50 local on the 7th
    [6, 20, '2026-12-07 07:05:00+07', 'in'], [6, 20, '2026-12-07 17:00:00+07', 'out'],
    [7, 20, '2026-12-07 07:05:01+07', 'in'], [7, 20, '2026-12-07 17:00:00+07', 'out'],
    [8, 30, '2026-12-07 07:20:00+07', 'in'], [8, 30, '2026-12-07 17:30:00+07', 'out'],
    [8, 30, '2026-12-08 07:20:00+07', 'in'], [8, 30, '2026-12-08 17:30:00+07', 'out'],
    [1, 10, '2026-12-08 07:25:00+07', 'in'], [1, 10, '2026-12-08 17:30:00+07', 'out'],
    [1, 10, '2026-12-06 09:00:00+07', 'in'], // Sunday is a working day: counts
  ],
  [
    [null, '07:30', 0, '17:30', '2026-01-01', '2026-12-07'], // old global rule, ends on the 7th
    [null, '07:20', 0, '17:30', '2026-12-08', null], // new global rule from the 8th
    [20, '07:00', 5, '17:00', '2026-12-01', null], // branch 20: own rule with 5 min grace
    [30, '07:15', 0, '17:30', '2026-12-08', null], // branch 30: own rule only from the 8th
  ],
);
const RANGE: Range = { from: '2026-12-06', to: '2026-12-09' };

describe.skipIf(!prisma)('daily attendance SQL (read-only, hand-checked)', () => {
  let rows: Att[];
  const get = (date: string, staff: number) => rows.find((r) => day(r.date) === date && r.staff_id === staff);

  beforeAll(async () => {
    rows = await readOnly<Att>(attendanceSelect(RANGE, SRC));
  });
  afterAll(() => prisma?.$disconnect());

  it('Sunday is a normal day; a day with no punch in the whole company has no rows', () => {
    expect(rows.filter((r) => day(r.date) === '2026-12-06')).toHaveLength(9);
    expect(get('2026-12-06', 1)).toMatchObject({ status: 'late' }); // 09:00 vs 07:30
    expect(get('2026-12-06', 2)).toMatchObject({ status: 'absent' });
    expect(rows.some((r) => day(r.date) === '2026-12-09')).toBe(false);
    expect(rows).toHaveLength(9 * 3);
  });

  it.each([
    ['07:30:00 sharp is on time', 1, { status: 'on_time', late_min: 0, early_min: 0, missing_out: false }],
    ['07:30:01 is late by 1 min; out 17:29:59 is early by 1 min', 2, { status: 'late', late_min: 1, early_min: 1 }],
    ['no punch is absent', 3, { status: 'absent', late_min: 0, early_min: 0, missing_out: false }],
    ['in but no out is missing_out', 4, { status: 'on_time', missing_out: true, early_min: 0 }],
    ['first in and last out are used', 5, { status: 'on_time', late_min: 0, early_min: 0 }],
    ['23:50 UTC on the 6th is 06:50 on the 7th in Vietnam', 9, { status: 'on_time' }],
    ['branch rule wins: 07:05:00 is inside 07:00 + 5 min grace; 17:00 out is not early', 6, { status: 'on_time', early_min: 0 }],
    ['branch rule: 07:05:01 is late, counted from 07:00 → 6 min', 7, { status: 'late', late_min: 6 }],
    ['branch rule not valid yet → global 07:30 applies', 8, { status: 'on_time' }],
  ])('2026-12-07: %s', (_name, staff, want) => {
    expect(get('2026-12-07', staff)).toMatchObject(want);
  });

  it('2026-12-08: new global rule 07:20 → 07:25 is late by 5', () => {
    expect(get('2026-12-08', 1)).toMatchObject({ status: 'late', late_min: 5 });
  });

  it('2026-12-08: branch 30 rule (07:15) now valid → 07:20 is late by 5', () => {
    expect(get('2026-12-08', 8)).toMatchObject({ status: 'late', late_min: 5 });
  });

  it('per-branch totals and "missing" source', async () => {
    const br = await readOnly<Br>(branchSelect(RANGE, SRC));
    const b = (date: string, id: number) => br.find((r) => day(r.date) === date && r.branch_id === id);
    expect(br).toHaveLength(4 * 3); // 06, 07, 08; not 09
    expect(b('2026-12-07', 10)).toMatchObject({
      staff_total: 6, present: 5, late: 1, absent: 1, early: 1, missing_out: 1, source_status: 'received',
    });
    expect(b('2026-12-07', 20)).toMatchObject({ staff_total: 2, present: 2, late: 1, absent: 0, source_status: 'received' });
    expect(b('2026-12-07', 40)).toMatchObject({ staff_total: 0, present: 0, source_status: 'missing' });
    expect(b('2026-12-08', 20)).toMatchObject({ staff_total: 2, present: 0, absent: 2, source_status: 'missing' });
  });
});

describe('checkRange', () => {
  it('accepts a normal range and rejects bad ones', async () => {
    const { checkRange } = await import('./summary.service.js');
    expect(() => checkRange('2026-12-07', '2026-12-21')).not.toThrow();
    expect(() => checkRange('2026-12-07', '2026-12-07')).not.toThrow();
    expect(() => checkRange('2026-12-08', '2026-12-07')).toThrow();
    expect(() => checkRange('2026-02-31', '2026-03-01')).toThrow();
    expect(() => checkRange('07/12/2026', '2026-12-21')).toThrow();
    expect(() => checkRange('2025-01-01', '2026-12-31')).toThrow();
  });
});

describe.skipIf(!prisma)('lockFor (read-only)', () => {
  it('takes the lock without failing ($queryRaw cannot read its void result)', async () => {
    const { lockFor } = await import('../prisma/lock.js');
    const p = new PrismaService();
    await expect(
      p.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        await lockFor(tx, 'test.lock');
      }),
    ).resolves.toBeUndefined();
    await p.$disconnect();
  });
});
