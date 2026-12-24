// The catalog and day-status queries on the local database, READ-ONLY session (Postgres refuses any write).
// Skipped when Postgres is not reachable or the 2026-12-22 migrations have not run yet.
import 'dotenv/config';
import type { ErrorsService } from '../errors/errors.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SourcesService } from '../sources/sources.service.js';
import type { SummaryService } from '../summary/summary.service.js';
import { CatalogService } from './catalog.service.js';

let prisma: PrismaService | undefined;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.searchParams.set('options', '-c default_transaction_read_only=on');
  process.env.DATABASE_URL = url.toString();
  prisma = new PrismaService();
  const [t] = await prisma.$queryRaw<{ ro: string; ok: boolean }[]>`SELECT current_setting('default_transaction_read_only') AS ro, to_regclass('core.app_user') IS NOT NULL AS ok`;
  if (t.ro !== 'on' || !t.ok) prisma = undefined;
} catch {
  prisma = undefined;
}

describe.skipIf(!prisma)('catalog on the local database (read-only)', () => {
  afterAll(() => prisma?.$disconnect());
  const catalog = () => new CatalogService(prisma!, {} as SummaryService, {} as ErrorsService);

  it('branches and staff agree with each other', async () => {
    const [branches, staff] = await Promise.all([catalog().branches(), catalog().staff()]);
    const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
    for (const b of branches) {
      expect(b.staffCount).toBe(staff.filter((s) => s.branch.id === b.id && (s.endDate === null || s.endDate >= today)).length);
      expect(Array.isArray(b.aliases)).toBe(true);
      if (staff.some((s) => s.branch.id === b.id)) expect(b.canDelete).toBe(false);
    }
  });

  it('14 calendar days, oldest first', async () => {
    const days = await new SourcesService(prisma!).attendanceDays();
    expect(days).toHaveLength(14);
    expect([...days].sort((a, b) => a.date.localeCompare(b.date))).toEqual(days);
    for (const d of days) {
      expect(d.missingCodes).toHaveLength(d.missing);
      expect([...new Set(d.missingCodes)].sort()).toEqual(d.missingCodes);
    }
  });
});
