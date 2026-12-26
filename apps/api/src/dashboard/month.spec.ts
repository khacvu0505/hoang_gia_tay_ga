// The month report on fixed rows (VALUES), in a READ ONLY transaction. Skipped when Postgres is not reachable.
import 'dotenv/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type Helper, monthHelpersSql, monthPeopleSql, type MonthPerson } from './month.js';

let prisma: PrismaService | undefined;
try {
  prisma = new PrismaService();
  await prisma.$queryRaw`SELECT 1`;
} catch {
  prisma = undefined;
}
const run = <T>(sql: Prisma.Sql) => prisma!.$transaction(async (tx) => { await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY'); return tx.$queryRaw<T[]>(sql); });
const table = (cols: string, ...rows: string[]) => Prisma.raw(`(SELECT * FROM (VALUES ${rows.join(',')}) v(${cols}))`);

// Person 1 of CN01: 3 days at home, then helps at CN10: two days with punches there, one written in the grid (half a day). Person 2 moves from CN01 to CN04.
const D = (n: number) => `date '2026-10-0${n}'`;
const T = {
  staff: table('id, code, name', "(1,'NV1','A')", "(2,'NV2','B')", "(3,'NV3','C')"),
  branch: table('id, code', "(1,'CN01')", "(4,'CN04')", "(10,'CN10')"),
  attendance: table('staff_id, date, branch_id, status',
    `(1,${D(1)},1,'on_time')`, `(1,${D(2)},1,'late')`, `(1,${D(3)},1,'on_time')`, `(1,${D(4)},1,'on_time')`, `(1,${D(5)},1,'late')`, `(1,${D(6)},1,'on_time')`, `(1,${D(7)},1,'off')`, `(1,${D(8)},1,'absent')`,
    `(2,${D(1)},1,'on_time')`, `(2,${D(2)},4,'on_time')`, `(2,${D(3)},4,'absent')`, `(3,${D(1)},10,'on_time')`),
  day: table('date, branch_id, source_status', ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `(${D(n)},1,'received')`), `(${D(1)},10,'received')`, `(${D(3)},4,'missing')`),
  mark: table('staff_id, date, kind, branch_id, choice', `(1,${D(6)},'half',10,NULL)`, `(1,${D(7)},'off',1,NULL)`, `(1,${D(4)},'full',1,NULL)`),
  // 23:30 on the 3rd in Vietnam is still the 3rd
  punch: table('staff_id, branch_id, punch_at', "(1,1,timestamptz '2026-10-03 23:30+07')", "(1,10,timestamptz '2026-10-04 07:20+07')", "(1,1,timestamptz '2026-10-04 17:40+07')", "(1,10,timestamptz '2026-10-05 07:50+07')"),
};
const R = ['2026-10-01', '2026-10-31'] as const;

describe.skipIf(!prisma)('month report (read-only, hand-checked)', () => {
  afterAll(() => prisma?.$disconnect());

  it('days at another branch count, are named, and the own branch stays', async () => {
    const [a] = await run<MonthPerson>(monthPeopleSql(...R, null, T));
    expect(a).toEqual({ staffId: 1, code: 'NV1', name: 'A', branches: 'CN01', work: 5.5, away: 2.5, awayAt: [{ code: 'CN10', days: 2.5 }], half: 1, off: 1, late: 2, absent: 1, noData: 0 });
  });

  it('a branch that sent nothing is not "vắng"; someone who moved is one line, or only the days of the asked branch', async () => {
    const all = await run<MonthPerson>(monthPeopleSql(...R, null, T));
    expect(all.find((p) => p.staffId === 2)).toMatchObject({ branches: 'CN01, CN04', work: 2, away: 0, awayAt: [], absent: 0, noData: 1 });
    const one = await run<MonthPerson>(monthPeopleSql(...R, 4, T));
    expect(one).toMatchObject([{ staffId: 2, branches: 'CN04', work: 1 }]);
  });

  it('a day somebody chose: the sheet names the branch, the punches count a whole day', async () => {
    // 4: punched at CN10, "Theo sheet" says CN01. 5: half in the sheet, "Theo máy" → a whole day at CN10
    const mark = table('staff_id, date, kind, branch_id, choice', `(1,${D(4)},'full',1,'sheet')`, `(1,${D(5)},'half',1,'machine')`, `(1,${D(6)},'half',10,'fixed')`);
    const [a] = await run<MonthPerson>(monthPeopleSql(...R, 1, { ...T, mark }));
    expect(a).toMatchObject({ staffId: 1, work: 5.5, away: 1.5, awayAt: [{ code: 'CN10', days: 1.5 }], half: 1 });
  });

  it('who came to help', async () => {
    expect(await run<Helper>(monthHelpersSql(...R, 10, T))).toEqual([{ staffId: 1, code: 'NV1', name: 'A', branch: 'CN01', days: 2.5 }]);
    expect(await run<Helper>(monthHelpersSql(...R, 1, T))).toEqual([]);
  });
});
