import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { type DayRow, daysSql, lastDaySql, waitingSql } from './sales.sql.js';

/** The calendar day in Vietnam (UTC+7, no daylight saving). */
export const vnToday = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  async days(today = vnToday()): Promise<{ lastDate: string | null; days: DayRow[]; waiting: { lines: number; money: number } }> {
    const [[last], [waiting]] = await Promise.all([
      this.prisma.$queryRaw<{ lastDate: string | null }[]>(lastDaySql(today)),
      this.prisma.$queryRaw<{ lines: number; money: number }[]>(waitingSql()),
    ]);
    const lastDate = last.lastDate;
    return { lastDate, days: lastDate ? await this.prisma.$queryRaw<DayRow[]>(daysSql(lastDate)) : [], waiting };
  }
}
