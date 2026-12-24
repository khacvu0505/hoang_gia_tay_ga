// Read-only queries for the dashboard. Everything comes from mart.* (built by the summary SQL) plus names from core.*.
// Dates in and out are local Vietnam dates as "YYYY-MM-DD"; times are local "HH:MM".
import { BadRequestException, Injectable } from '@nestjs/common';
import { branchOn, staffOn } from '../catalog/branch-on.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkRange, localDate } from '../summary/summary.service.js';
import { TZ } from '../summary/daily.sql.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function checkDate(d: unknown, name = 'date'): string {
  if (typeof d !== 'string' || !DATE_RE.test(d) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) {
    throw new BadRequestException(`${name} must be a date, YYYY-MM-DD.`);
  }
  return d;
}

const sumSent = (column: 'staff_total' | 'present' | 'late' | 'absent' | 'early' | 'missing_out') =>
  Prisma.sql`COALESCE(sum(${Prisma.raw(column)}) FILTER (WHERE source_status <> 'missing'), 0)::int`;

const STATUSES = ['on_time', 'late', 'absent'] as const;

/** Lowercase, no Vietnamese accents, so "nguyen van" finds "Nguyễn Văn". */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();
}

export type DayRow = {
  date: string;
  staffTotal: number;
  present: number;
  late: number;
  absent: number;
  early: number;
  missingOut: number;
  branchesMissing: number;
  branchesClosed: number;
  avgLateMin: number | null;
};

export type StaffDayRow = { date: string; status: string; firstIn: string | null; lastOut: string | null; lateMin: number; earlyMin: number; missingOut: boolean };
const MART = { attendance: Prisma.sql`mart.daily_attendance`, branch: Prisma.sql`mart.daily_branch` };
/**
 * The days of one person, newest first. No punch while the branch has not sent its file = "no_data": nobody knows if they came.
 * People and totals of a day leave such a branch out for the same reason. A punch made at another branch still counts. `src`: fixed rows in the tests.
 */
export const staffDaysSql = (staffId: number, from: string, to: string, src = MART) => Prisma.sql`
  SELECT to_char(a.date, 'YYYY-MM-DD') AS date,
         CASE WHEN a.status::text = 'absent' AND d.source_status = 'missing' THEN 'no_data' ELSE a.status::text END AS status,
         to_char(a.first_in AT TIME ZONE ${TZ}, 'HH24:MI') AS "firstIn",
         to_char(a.last_out AT TIME ZONE ${TZ}, 'HH24:MI') AS "lastOut",
         a.late_min AS "lateMin", a.early_min AS "earlyMin", a.missing_out AS "missingOut"
  FROM ${src.attendance} a
  LEFT JOIN ${src.branch} d ON d.date = a.date AND d.branch_id = a.branch_id
  WHERE a.staff_id = ${staffId} AND a.date BETWEEN ${from}::date AND ${to}::date
  ORDER BY a.date DESC`;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** First and last date in the summary. null when empty. */
  async meta(): Promise<{ firstDate: string; lastDate: string } | null> {
    const [r] = await this.prisma.$queryRaw<{ first: string | null; last: string | null }[]>`
      SELECT to_char(min(date), 'YYYY-MM-DD') AS first, to_char(max(date), 'YYYY-MM-DD') AS last FROM mart.daily_branch`;
    return r?.first && r.last ? { firstDate: r.first, lastDate: r.last } : null;
  }

  async branches() {
    return this.prisma.$queryRaw<{ id: number; code: string; name: string; staffCount: number }[]>`
      SELECT b.id, b.code, b.name, count(s.id)::int AS "staffCount"
      FROM core.branch b LEFT JOIN ${staffOn(localDate(new Date()))} s ON s.branch_id = b.id AND (s.end_date IS NULL OR s.end_date >= ${localDate(new Date())}::date)
      GROUP BY b.id ORDER BY b.code`;
  }

  /**
   * One row per work day: totals over all branches (or one branch, or one brand = the name before " · "). Branches that have not sent that day are left out of the
   * numbers and counted in branchesMissing: nobody knows yet who came to work there.
   */
  async days(from: string, to: string, branchId?: number, brand?: string): Promise<DayRow[]> {
    checkRange(from, to);
    const b = branchId ?? null;
    const own = brand ? Prisma.sql`AND branch_id IN (SELECT id FROM core.branch WHERE split_part(name, ' · ', 1) = ${brand})` : Prisma.empty;
    return this.prisma.$queryRaw<DayRow[]>`
      WITH br AS (
        SELECT date,
               ${sumSent('staff_total')} AS "staffTotal", ${sumSent('present')} AS present, ${sumSent('late')} AS late,
               ${sumSent('absent')} AS absent, ${sumSent('early')} AS early, ${sumSent('missing_out')} AS "missingOut",
               count(*) FILTER (WHERE source_status = 'missing' AND staff_total > 0)::int AS "branchesMissing",
               count(*) FILTER (WHERE source_status = 'closed')::int AS "branchesClosed"
        FROM mart.daily_branch
        WHERE date BETWEEN ${from}::date AND ${to}::date AND (${b}::int IS NULL OR branch_id = ${b}::int) ${own}
        GROUP BY date
      ),
      lm AS (
        SELECT date, round(avg(late_min) FILTER (WHERE status = 'late'), 1)::float AS "avgLateMin"
        FROM mart.daily_attendance
        WHERE date BETWEEN ${from}::date AND ${to}::date AND (${b}::int IS NULL OR branch_id = ${b}::int) ${own}
        GROUP BY date
      )
      SELECT to_char(br.date, 'YYYY-MM-DD') AS date, br."staffTotal", br.present, br.late, br.absent, br.early,
             br."missingOut", br."branchesMissing", br."branchesClosed", lm."avgLateMin"
      FROM br LEFT JOIN lm USING (date)
      ORDER BY br.date`;
  }

  /** Per-branch numbers for one day, optionally only one branch. A closed branch has sourceStatus 'closed', its reason, and how many staff punched anyway. */
  async branchDay(date: string, branchId?: number) {
    checkDate(date);
    return this.prisma.$queryRaw<
      {
        branchId: number;
        code: string;
        name: string;
        staffTotal: number;
        present: number;
        late: number;
        absent: number;
        early: number;
        missingOut: number;
        sourceStatus: 'received' | 'missing' | 'closed';
        closedReason: string | null;
        closedPunchStaff: number;
      }[]
    >`
      SELECT d.branch_id AS "branchId", b.code, b.name, d.staff_total AS "staffTotal", d.present, d.late, d.absent,
             d.early, d.missing_out AS "missingOut", d.source_status AS "sourceStatus",
             d.closed_reason AS "closedReason", d.closed_punch_staff AS "closedPunchStaff"
      FROM mart.daily_branch d JOIN core.branch b ON b.id = d.branch_id
      WHERE d.date = ${date}::date AND (${branchId ?? null}::int IS NULL OR d.branch_id = ${branchId ?? null}::int)
      ORDER BY b.code`;
  }

  /** People for one day, optionally one branch and one status. Late first, then absent. Same people as counted in days(). */
  async people(date: string, branchId?: number, status?: string) {
    checkDate(date);
    if (status !== undefined && !(STATUSES as readonly string[]).includes(status)) {
      throw new BadRequestException(`status must be one of: ${STATUSES.join(', ')}.`);
    }
    const b = branchId ?? null;
    const st = status ?? null;
    return this.prisma.$queryRaw<
      {
        staffId: number;
        code: string;
        name: string;
        branchCode: string;
        status: string;
        firstIn: string | null;
        lastOut: string | null;
        lateMin: number;
        earlyMin: number;
        missingOut: boolean;
      }[]
    >`
      SELECT a.staff_id AS "staffId", s.code, s.name, b.code AS "branchCode", a.status::text AS status,
             to_char(a.first_in AT TIME ZONE ${TZ}, 'HH24:MI') AS "firstIn",
             to_char(a.last_out AT TIME ZONE ${TZ}, 'HH24:MI') AS "lastOut",
             a.late_min AS "lateMin", a.early_min AS "earlyMin", a.missing_out AS "missingOut"
      FROM mart.daily_attendance a
      JOIN core.staff s ON s.id = a.staff_id
      JOIN core.branch b ON b.id = a.branch_id
      JOIN mart.daily_branch d ON d.date = a.date AND d.branch_id = a.branch_id AND d.source_status <> 'missing'
      WHERE a.date = ${date}::date
        AND (${b}::int IS NULL OR a.branch_id = ${b}::int)
        AND (${st}::text IS NULL OR a.status::text = ${st}::text)
      ORDER BY CASE a.status WHEN 'late' THEN 0 WHEN 'absent' THEN 1 ELSE 2 END, a.late_min DESC, s.code`;
  }

  /** Staff late most often in the range, of one branch or one brand (cut to `limit` after that, so a small brand keeps its own people). Ties: more late minutes first. */
  async topLate(from: string, to: string, limit = 5, branchId?: number, brand?: string) {
    checkRange(from, to);
    const n = Math.min(Math.max(Math.trunc(limit) || 5, 1), 50);
    return this.prisma.$queryRaw<
      { staffId: number; code: string; name: string; branchCode: string; branchName: string; lateDays: number; lateMin: number }[]
    >`
      SELECT a.staff_id AS "staffId", s.code, s.name, b.code AS "branchCode", b.name AS "branchName",
             count(*)::int AS "lateDays", sum(a.late_min)::int AS "lateMin"
      FROM mart.daily_attendance a
      JOIN core.staff s ON s.id = a.staff_id
      JOIN core.branch b ON b.id = a.branch_id
      WHERE a.status = 'late' AND a.date BETWEEN ${from}::date AND ${to}::date
        AND (${branchId ?? null}::int IS NULL OR a.branch_id = ${branchId ?? null}::int)
        ${brand ? Prisma.sql`AND split_part(b.name, ' · ', 1) = ${brand}` : Prisma.empty}
      GROUP BY a.staff_id, s.code, s.name, b.code, b.name
      ORDER BY "lateDays" DESC, "lateMin" DESC, s.code
      LIMIT ${n}`;
  }

  /** Staff and branches matching q (code or name, accents ignored). Small lists, so it is done in memory. */
  async search(q: string) {
    const needle = fold(q ?? '');
    if (needle.length === 0) return { staff: [], branches: [] };
    const today = localDate(new Date());
    const [staff, branches] = await Promise.all([
      this.prisma.staff.findMany({ select: { id: true, code: true, name: true, branch: { select: { code: true } }, moves: { select: { date: true, fromBranch: { select: { code: true } } } } } }),
      this.prisma.branch.findMany({ select: { id: true, code: true, name: true } }),
    ]);
    const hit = (...xs: string[]) => xs.some((x) => fold(x).includes(needle));
    return {
      staff: staff
        .filter((s) => hit(s.code, s.name))
        .slice(0, 10)
        .map((s) => ({ id: s.id, code: s.code, name: s.name, branchCode: branchOn(s, today).now.code })),
      branches: branches.filter((b) => hit(b.code, b.name)).slice(0, 5),
    };
  }

  /** One person's days in the range, newest first. */
  async staffDays(staffId: number, from: string, to: string) {
    checkRange(from, to);
    const found = await this.prisma.staff.findUnique({
      where: { id: staffId },
      select: { id: true, code: true, name: true, branch: { select: { code: true, name: true } }, moves: { select: { date: true, fromBranch: { select: { code: true, name: true } } } } },
    });
    if (!found) throw new BadRequestException(`No staff with id ${staffId}.`);
    const { now, next } = branchOn(found, localDate(new Date()));
    const staff = { id: found.id, code: found.code, name: found.name, branch: now, next };
    return { staff, days: await this.prisma.$queryRaw<StaffDayRow[]>(staffDaysSql(staffId, from, to)) };
  }
}
