import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { localDate } from '../summary/summary.service.js';

/** Attendance received for one calendar day. All zero and not closed = nothing came (yet). */
export type ReceivedDay = { date: string; received: number; missing: number; missingCodes: string[]; closed: number; companyClosed: boolean };

@Injectable()
export class SourcesService {
  constructor(private readonly prisma: PrismaService) {}

  /** The last n calendar days up to today (Vietnam), oldest first. Branches without staff are not expected to send. */
  attendanceDays(n = 14): Promise<ReceivedDay[]> {
    const today = localDate(new Date());
    return this.prisma.$queryRaw<ReceivedDay[]>`
      SELECT to_char(d, 'YYYY-MM-DD') AS date,
             count(b.branch_id) FILTER (WHERE b.source_status = 'received')::int AS received,
             count(b.branch_id) FILTER (WHERE b.source_status = 'missing' AND b.staff_total > 0)::int AS missing,
             COALESCE(array_agg(br.code ORDER BY br.code) FILTER (WHERE b.source_status = 'missing' AND b.staff_total > 0), '{}') AS "missingCodes",
             count(b.branch_id) FILTER (WHERE b.source_status = 'closed')::int AS closed,
             EXISTS (SELECT 1 FROM core.branch_closure c WHERE c.branch_id IS NULL AND d::date BETWEEN c.date_from AND c.date_to) AS "companyClosed"
      FROM generate_series(${today}::date - (${n}::int - 1), ${today}::date, interval '1 day') AS d
      LEFT JOIN mart.daily_branch b ON b.date = d::date
      LEFT JOIN core.branch br ON br.id = b.branch_id
      GROUP BY d
      ORDER BY d`;
  }
}
