import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ATTENDANCE_COLUMNS,
  attendanceSelect,
  BRANCH_COLUMNS,
  branchSelect,
  DEFAULT_DAYS_OFF,
  TZ,
  type Range,
} from './daily.sql.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_DAYS = 366;

const VN_OFFSET_MS = 7 * 3_600_000;
/** Instant → its date in Vietnam, YYYY-MM-DD. */
export const localDate = (d: Date) => new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Clips [from, to] to what the data covers and to MAX_DAYS (keeps the newest days). null = nothing to do. */
export function clipRange(from: string, to: string, data: { from: string; to: string } | null) {
  if (!data) return null;
  const start = from > data.from ? from : data.from;
  const end = to < data.to ? to : data.to;
  if (start > end) return null;
  const minStart = addDays(end, -(MAX_DAYS - 1));
  return { from: start > minStart ? start : minStart, to: end };
}

export function checkRange(from: string, to: string): void {
  for (const d of [from, to]) {
    if (!DATE_RE.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`)) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) {
      throw new BadRequestException(`Bad date "${d}". Use YYYY-MM-DD.`);
    }
  }
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  if (days < 1) throw new BadRequestException('"from" must be on or before "to".');
  if (days > MAX_DAYS) throw new BadRequestException(`Range too long (${days} days). Limit is ${MAX_DAYS}.`);
}

@Injectable()
export class SummaryService {
  constructor(private readonly prisma: PrismaService) {}

  /** First and last local date that has punches. null when there are none. */
  async dataRange(): Promise<{ from: string; to: string } | null> {
    const [row] = await this.prisma.$queryRaw<{ from: string | null; to: string | null }[]>`
      SELECT to_char(min((punch_at AT TIME ZONE ${TZ})::date), 'YYYY-MM-DD') AS "from",
             to_char(max((punch_at AT TIME ZONE ${TZ})::date), 'YYYY-MM-DD') AS "to"
      FROM core.punch`;
    return row?.from && row.to ? { from: row.from, to: row.to } : null;
  }

  /** Rebuilds the part of [from, to] that has data (default: all of it). null when there is nothing to rebuild. */
  async rebuildData(from = '0001-01-01', to = '9999-12-31') {
    const r = clipRange(from, to, await this.dataRange());
    return r ? this.rebuild(r.from, r.to) : null;
  }

  /**
   * Rebuilds mart.daily_attendance and mart.daily_branch for [from, to] (local dates):
   * delete the range, insert it again, in one transaction. Running it twice gives the same rows.
   */
  async rebuild(from: string, to: string, daysOff: number[] = DEFAULT_DAYS_OFF) {
    checkRange(from, to);
    const r: Range = { from, to, daysOff };
    return this.prisma.$transaction(
      async (tx) => {
        // One rebuild at a time, so two overlapping ranges cannot interleave.
        await lockFor(tx, 'mart.rebuild');
        await tx.$executeRaw`DELETE FROM mart.daily_attendance WHERE date BETWEEN ${from}::date AND ${to}::date`;
        await tx.$executeRaw`DELETE FROM mart.daily_branch WHERE date BETWEEN ${from}::date AND ${to}::date`;
        const staffDays = await tx.$executeRaw(
          Prisma.sql`INSERT INTO mart.daily_attendance (${ATTENDANCE_COLUMNS}) ${attendanceSelect(r)}`,
        );
        const branchDays = await tx.$executeRaw(
          Prisma.sql`INSERT INTO mart.daily_branch (${BRANCH_COLUMNS}) ${branchSelect(r)}`,
        );
        return { from, to, staffDays, branchDays };
      },
      { timeout: 60_000 },
    );
  }
}
