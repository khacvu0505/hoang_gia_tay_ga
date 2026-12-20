// RulesService.preview on the local database over a READ-ONLY session (Postgres refuses any write).
// Skipped when Postgres or the data is missing. SEED_CHECK=1 also checks the demo numbers (172 → 516 late at 07:20).
import 'dotenv/config';
import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SummaryService } from '../summary/summary.service.js';
import { RulesService } from './rules.service.js';

let prisma: PrismaService | undefined;
let rules: RulesService | undefined;
let open: { lateAfter: string; graceMin: number; earlyBefore: string; validFrom: Date } | null = null;
let data: { from: string; to: string } | null = null;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.searchParams.set('options', '-c default_transaction_read_only=on');
  process.env.DATABASE_URL = url.toString();
  prisma = new PrismaService();
  const [ro] = await prisma.$queryRaw<{ v: string }[]>`SELECT current_setting('default_transaction_read_only') AS v`;
  if (ro.v !== 'on') throw new Error('session is not read-only');
  const summary = new SummaryService(prisma);
  rules = new RulesService(prisma, summary);
  open = await prisma.rule.findFirst({ where: { branchId: null, validTo: null }, orderBy: { validFrom: 'desc' } });
  data = await summary.dataRange();
} catch {
  prisma = undefined;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const minus = (hhmm: string, min: number) => {
  const [h, m] = hhmm.split(':').map(Number);
  const t = h * 60 + m - min;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

describe.skipIf(!prisma || !open || !data)('RulesService.preview (read-only)', () => {
  afterAll(() => prisma?.$disconnect());
  const start = () => (ymd(open!.validFrom) > data!.from ? ymd(open!.validFrom) : data!.from);

  it('the same rule changes nothing', async () => {
    const res = await rules!.preview({ branchId: null, ...open!, validFrom: start() });
    expect(res.range?.to).toBe(data!.to);
    expect(res.after).toEqual(res.now);
  });

  it('a stricter late time never gives fewer late days or minutes', async () => {
    const res = await rules!.preview({ branchId: null, ...open!, lateAfter: minus(open!.lateAfter, 10), validFrom: start() });
    expect(res.after!.late).toBeGreaterThanOrEqual(res.now!.late);
    expect(res.after!.lateMin).toBeGreaterThan(res.now!.lateMin);
    expect(res.after!.absent).toBe(res.now!.absent);
  });

  it('a start before the current version is refused, like create()', async () => {
    const before = ymd(new Date(open!.validFrom.getTime() - 86_400_000));
    await expect(rules!.preview({ branchId: null, ...open!, validFrom: before })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('no data after the start → nothing to compare', async () => {
    const res = await rules!.preview({ branchId: null, ...open!, validFrom: '2099-01-01' });
    expect(res).toEqual({ range: null, now: null, after: null });
  });

  // Seed with 22 branches / 152 staff. Right after `pnpm demo:reset` the data ends 19/12; after the demo's upload, 21/12.
  it.skipIf(process.env.SEED_CHECK !== '1')('seed demo: 07:30 → 07:20 from 2026-12-07 (172 → 516, or 192 → 571 with 21/12)', async () => {
    const res = await rules!.preview({ branchId: null, lateAfter: '07:20', graceMin: 0, earlyBefore: '17:30', validFrom: '2026-12-07' });
    const want = data!.to === '2026-12-19' ? [172, 516, 3936, 7349] : [192, 571, 4350, 8166];
    expect([res.now!.late, res.after!.late, res.now!.lateMin, res.after!.lateMin]).toEqual(want);
  });
});
