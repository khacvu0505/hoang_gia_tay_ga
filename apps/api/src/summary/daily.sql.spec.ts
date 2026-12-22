// Hand-checked cases for the summary SQL. Inputs are VALUES lists, not tables, and every query runs in a
// READ ONLY transaction: these tests never write to the database. Skipped when Postgres is not reachable.
import 'dotenv/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { attendanceSelect, branchSelect, type Range, type Sources } from './daily.sql.js';

type Staff = [id: number, branchId: number, start?: string | null, end?: string | null];
type Move = [staffId: number, fromBranchId: number, date: string];
type Punch = [staffId: number, branchId: number, at: string, type: 'in' | 'out'];
type Rule = [branchId: number | null, lateAfter: string, graceMin: number, earlyBefore: string, validFrom: string, validTo: string | null];
type Closure = [branchId: number | null, from: string, to: string, reason: string];

const values = (rows: Prisma.Sql[], cols: string, empty: string) =>
  rows.length ? Prisma.sql`SELECT * FROM (VALUES ${Prisma.join(rows)}) AS t(${Prisma.raw(cols)})` : Prisma.raw(empty);

function sources(staff: Staff[], branches: number[], punches: Punch[], rules: Rule[], closures: Closure[] = [], moves: Move[] = []): Sources {
  return {
    staff: values(
      staff.map(([id, b, start, end]) => Prisma.sql`(${id}::int, ${b}::int, ${start ?? null}::date, ${end ?? null}::date)`),
      'id, branch_id, start_date, end_date',
      'SELECT 0 AS id, 0 AS branch_id, NULL::date AS start_date, NULL::date AS end_date WHERE false',
    ),
    move: values(
      moves.map(([s, b, d]) => Prisma.sql`(${s}::int, ${b}::int, ${d}::date)`),
      'staff_id, from_branch_id, date',
      'SELECT 0 AS staff_id, 0 AS from_branch_id, NULL::date AS date WHERE false',
    ),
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
    closure: values(
      closures.map(([b, f, t, why]) => Prisma.sql`(${b}::int, ${f}::date, ${t}::date, ${why}::text)`),
      'branch_id, date_from, date_to, reason',
      'SELECT NULL::int AS branch_id, NULL::date AS date_from, NULL::date AS date_to, NULL::text AS reason WHERE false',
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

// Once, after every block below has run (a disconnect inside one block would break the next one).
afterAll(() => prisma?.$disconnect());

async function readOnly<T>(sql: Prisma.Sql): Promise<T[]> {
  return prisma!.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    return tx.$queryRaw<T[]>(sql);
  });
}

type Att = { date: Date; staff_id: number; branch_id: number; status: string; late_min: number; early_min: number; missing_out: boolean };
type Br = {
  date: Date; branch_id: number; staff_total: number; present: number; late: number; absent: number; early: number; missing_out: number;
  source_status: string; closed_reason: string | null; closed_punch_staff: number;
};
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

// Same data, plus closures: branch 20 closed on the 7th (its staff 6 and 7 punched anyway); every branch closed on
// the 8th, and branch 30 has its own closure that day too (its reason wins). Staff 8 (branch 30) and 1 (branch 10)
// punched on the 8th.
const CLOSED: Sources = {
  ...SRC,
  closure: sources([], [], [], [], [
    [20, '2026-12-07', '2026-12-07', 'Đi du lịch'],
    [null, '2026-12-08', '2026-12-08', 'Tết'],
    [30, '2026-12-08', '2026-12-09', 'Sửa cửa hàng'],
  ]).closure,
};

describe.skipIf(!prisma)('branch closures (read-only, hand-checked)', () => {
  let att: Att[];
  let br: Br[];
  const b = (date: string, id: number) => br.find((r) => day(r.date) === date && r.branch_id === id);

  beforeAll(async () => {
    att = await readOnly<Att>(attendanceSelect(RANGE, CLOSED));
    br = await readOnly<Br>(branchSelect(RANGE, CLOSED));
  });

  it('staff of a closed branch get no row that day (not absent), even if they punched', () => {
    expect(att.filter((r) => day(r.date) === '2026-12-06')).toHaveLength(9); // no closure on the 6th
    const on7 = att.filter((r) => day(r.date) === '2026-12-07');
    expect(on7).toHaveLength(7);
    expect(on7.some((r) => r.branch_id === 20)).toBe(false);
    expect(att.some((r) => day(r.date) === '2026-12-08')).toBe(false); // every branch closed
  });

  it('open branches keep the same numbers as without closures', () => {
    expect(b('2026-12-07', 10)).toMatchObject({
      staff_total: 6, present: 5, late: 1, absent: 1, early: 1, missing_out: 1, source_status: 'received',
      closed_reason: null, closed_punch_staff: 0,
    });
  });

  it('a closed branch says "closed", with the reason and how many staff punched anyway', () => {
    expect(b('2026-12-07', 20)).toMatchObject({
      staff_total: 0, present: 0, absent: 0, source_status: 'closed', closed_reason: 'Đi du lịch', closed_punch_staff: 2,
    });
    expect(b('2026-12-08', 10)).toMatchObject({ source_status: 'closed', closed_reason: 'Tết', closed_punch_staff: 1 });
    expect(b('2026-12-08', 40)).toMatchObject({ source_status: 'closed', closed_reason: 'Tết', closed_punch_staff: 0 });
  });

  it("a branch's own closure wins over the all-branches one for the reason", () => {
    expect(b('2026-12-08', 30)).toMatchObject({ source_status: 'closed', closed_reason: 'Sửa cửa hàng', closed_punch_staff: 1 });
  });

  it('a day with no punch at all still has no rows', () => {
    expect(br.some((r) => day(r.date) === '2026-12-09')).toBe(false);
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

describe.skipIf(!prisma)('first / last working day and moves between branches', () => {
  const R: Range = { from: '2026-12-07', to: '2026-12-10' };
  // Staff 1 punches every day, so every day has data.
  const everyDay: Punch[] = ['07', '08', '09', '10'].map((d) => [1, 10, `2026-12-${d} 07:00:00+07`, 'in']);
  const RULE: Rule[] = [[null, '07:30', 0, '17:30', '2026-01-01', null]];
  const of = async (src: Sources, id: number) =>
    (await readOnly<Att>(attendanceSelect(R, src))).filter((a) => a.staff_id === id).map((a) => [day(a.date).slice(8), a.branch_id, a.status]);

  it('counts from the first to the last working day, both included', async () => {
    const src = sources([[1, 10], [2, 10, '2026-12-08', '2026-12-09'], [3, 10, null, '2026-12-07'], [4, 10, '2026-12-10', null]], [10], everyDay, RULE);
    expect(await of(src, 2)).toEqual([['08', 10, 'absent'], ['09', 10, 'absent']]);
    expect(await of(src, 3)).toEqual([['07', 10, 'absent']]);
    expect(await of(src, 4)).toEqual([['10', 10, 'absent']]);
    const totals = (await readOnly<Br>(branchSelect(R, src))).map((b) => b.staff_total);
    expect(totals).toEqual([2, 2, 2, 2]);
  });

  it('a punch outside those days still counts', async () => {
    const src = sources([[1, 10], [2, 10, '2026-12-10', null]], [10], [...everyDay, [2, 10, '2026-12-08 08:00:00+07', 'in']], RULE);
    expect(await of(src, 2)).toEqual([['08', 10, 'late'], ['10', 10, 'absent']]);
  });

  it('before a move the old branch keeps the person, with its own rule and closures', async () => {
    const src = sources(
      [[1, 10], [2, 30]], [10, 20, 30],
      [...everyDay, [2, 10, '2026-12-07 07:20:00+07', 'in'], [2, 30, '2026-12-10 07:20:00+07', 'in']],
      [...RULE, [10, '07:15', 0, '17:30', '2026-01-01', null]],
      [[20, '2026-12-09', '2026-12-09', 'Sửa']],
      [[2, 10, '2026-12-08'], [2, 20, '2026-12-10']], // 10 → 20 on the 8th → 30 on the 10th
    );
    expect(await of(src, 2)).toEqual([['07', 10, 'late'], ['08', 20, 'absent'], ['10', 30, 'on_time']]);
  });
});
