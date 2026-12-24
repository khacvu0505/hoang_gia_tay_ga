import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { attendanceSelect, TABLE_SOURCES, type Sources } from '../summary/daily.sql.js';
import { clipRange, localDate, SummaryService } from '../summary/summary.service.js';

export type RuleInput = {
  branchId: number | null;
  lateAfter: string;
  graceMin: number;
  earlyBefore: string;
  validFrom: string;
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_GRACE = 120;

const asDate = (s: string) => new Date(`${s}T00:00:00Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Checks the request body. Throws 400 with a plain message. */
export function parseRuleInput(body: unknown): RuleInput {
  if (typeof body !== 'object' || body === null) throw new BadRequestException('Send a JSON object.');
  const b = body as Record<string, unknown>;
  const branchId = b.branchId ?? null;
  if (branchId !== null && !(Number.isInteger(branchId) && (branchId as number) > 0)) {
    throw new BadRequestException('branchId must be a branch id, or null for all branches.');
  }
  const { lateAfter, earlyBefore, validFrom } = b;
  if (typeof lateAfter !== 'string' || !HHMM.test(lateAfter)) throw new BadRequestException('lateAfter must be HH:MM, e.g. 07:30.');
  if (typeof earlyBefore !== 'string' || !HHMM.test(earlyBefore)) throw new BadRequestException('earlyBefore must be HH:MM, e.g. 17:30.');
  if (earlyBefore <= lateAfter) throw new BadRequestException('earlyBefore must be later than lateAfter.');
  const graceMin = b.graceMin ?? 0;
  if (!Number.isInteger(graceMin) || (graceMin as number) < 0 || (graceMin as number) > MAX_GRACE) {
    throw new BadRequestException(`graceMin must be a whole number from 0 to ${MAX_GRACE}.`);
  }
  if (typeof validFrom !== 'string' || !DATE.test(validFrom) || ymd(asDate(validFrom)) !== validFrom) {
    throw new BadRequestException('validFrom must be a date, YYYY-MM-DD.');
  }
  return { branchId: branchId as number | null, lateAfter, graceMin: graceMin as number, earlyBefore, validFrom };
}

/**
 * core.rule as it would look after create(input): the open version of the same scope ends the day before,
 * a version starting the same day is replaced, and the new one is added. Read-only SQL, used by preview().
 */
export function proposedRuleSource(input: RuleInput): Prisma.Sql {
  const b = input.branchId;
  const vf = input.validFrom;
  return Prisma.sql`
    SELECT branch_id, late_after, grace_min, early_before, valid_from,
           CASE WHEN branch_id IS NOT DISTINCT FROM ${b}::int AND valid_to IS NULL AND valid_from < ${vf}::date
                THEN ${vf}::date - 1 ELSE valid_to END AS valid_to
    FROM core.rule
    WHERE NOT (branch_id IS NOT DISTINCT FROM ${b}::int AND valid_to IS NULL AND valid_from = ${vf}::date)
    UNION ALL
    SELECT ${b}::int, ${input.lateAfter}::text, ${input.graceMin}::int, ${input.earlyBefore}::text, ${vf}::date, NULL::date`;
}

type Counts = { late: number; absent: number; early: number; lateMin: number };

@Injectable()
export class RulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: SummaryService,
  ) {}

  /** All rule versions, global first, newest first. */
  async list() {
    const rules = await this.prisma.rule.findMany({
      include: { branch: { select: { code: true, name: true } } },
      orderBy: [{ branchId: { sort: 'asc', nulls: 'first' } }, { validFrom: 'desc' }],
    });
    return rules.map((r) => ({
      id: r.id,
      branchId: r.branchId,
      branch: r.branch ?? null,
      lateAfter: r.lateAfter,
      graceMin: r.graceMin,
      earlyBefore: r.earlyBefore,
      validFrom: ymd(r.validFrom),
      validTo: r.validTo ? ymd(r.validTo) : null,
    }));
  }

  /**
   * Adds a rule version from validFrom on, for one branch or for all (branchId null).
   * The open version for the same scope ends the day before, so earlier days keep their old rule.
   * Same validFrom as the open version → that version is changed in place.
   * Then the summary is rebuilt from validFrom to the last day with data.
   */
  private async checkBranch(branchId: number | null) {
    if (branchId === null) return;
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } });
    if (!branch) throw new BadRequestException(`No branch with id ${branchId}.`);
  }

  /**
   * What would change if this rule were saved: late / absent / early counts now vs after, over the days
   * from validFrom that have data. Runs in a READ ONLY transaction; nothing is written.
   */
  async preview(input: RuleInput) {
    await this.checkBranch(input.branchId);
    const open = await this.prisma.rule.findFirst({
      where: { branchId: input.branchId, validTo: null },
      orderBy: { validFrom: 'desc' },
      select: { validFrom: true },
    });
    if (open && asDate(input.validFrom) < open.validFrom) {
      throw new BadRequestException(`validFrom must be on or after ${ymd(open.validFrom)} (the current rule's start).`);
    }
    const range = clipRange(input.validFrom, '9999-12-31', await this.summary.dataRange());
    if (!range) return { range: null, now: null, after: null };

    const count = (src: Sources) => Prisma.sql`
      SELECT count(*) FILTER (WHERE status = 'late')::int AS late,
             count(*) FILTER (WHERE status = 'absent')::int AS absent,
             count(*) FILTER (WHERE early_min > 0)::int AS early,
             coalesce(sum(late_min), 0)::int AS "lateMin"
      FROM (${attendanceSelect(range, src)}) a`;
    const [now, after] = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      const [n] = await tx.$queryRaw<Counts[]>(count(TABLE_SOURCES));
      const [a] = await tx.$queryRaw<Counts[]>(count({ ...TABLE_SOURCES, rule: proposedRuleSource(input) }));
      return [n, a];
    });
    return { range, now, after };
  }

  async create(input: RuleInput) {
    await this.checkBranch(input.branchId);
    const from = asDate(input.validFrom);
    const values = { lateAfter: input.lateAfter, graceMin: input.graceMin, earlyBefore: input.earlyBefore };

    const rule = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, 'core.rule');
      const open = await tx.rule.findFirst({
        where: { branchId: input.branchId, validTo: null },
        orderBy: { validFrom: 'desc' },
      });
      if (open && from < open.validFrom) {
        throw new BadRequestException(`validFrom must be on or after ${ymd(open.validFrom)} (the current rule's start).`);
      }
      if (open && from.getTime() === open.validFrom.getTime()) {
        return tx.rule.update({ where: { id: open.id }, data: values });
      }
      if (open) {
        await tx.rule.update({ where: { id: open.id }, data: { validTo: new Date(from.getTime() - 86_400_000) } });
      }
      return tx.rule.create({ data: { ...values, branchId: input.branchId, validFrom: from } });
    });

    const rebuilt = await this.summary.rebuildData(input.validFrom);
    return { ruleId: rule.id, rebuilt };
  }

  /**
   * Takes back a version whose first day has not come: nothing was counted with it yet. The version before it goes on until where this one ended,
   * so no day is left without a rule. A version that has begun stays: add a new one instead.
   */
  async remove(id: number) {
    const from = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, 'core.rule');
      const rule = await tx.rule.findUnique({ where: { id } });
      if (!rule) throw new NotFoundException('Không tìm thấy quy tắc này. Tải lại trang để xem.');
      if (ymd(rule.validFrom) <= localDate(new Date())) throw new ConflictException('Quy tắc này đã bắt đầu nên không xoá được. Hãy lưu một quy tắc mới.');
      await tx.rule.updateMany({ where: { branchId: rule.branchId, validTo: new Date(rule.validFrom.getTime() - 86_400_000) }, data: { validTo: rule.validTo } });
      await tx.rule.delete({ where: { id } });
      return ymd(rule.validFrom);
    });
    return { id, rebuilt: await this.summary.rebuildData(from) };
  }
}
