import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MAX_DAYS, SummaryService } from '../summary/summary.service.js';

/** branchIds null = every branch (one row with branch_id NULL); else one row per branch. */
export type ClosureCreate = { branchIds: number[] | null; dateFrom: string; dateTo: string; reason: string };
export type ClosureUpdate = { branchId: number | null; dateFrom: string; dateTo: string; reason: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_REASON = 100;

const asDate = (s: string) => new Date(`${s}T00:00:00Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

function obj(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new BadRequestException('Send a JSON object.');
  return body as Record<string, unknown>;
}

const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

/** Dates (YYYY-MM-DD, real days, from ≤ to, at most MAX_DAYS) and a short reason. */
function parseCommon(b: Record<string, unknown>) {
  const { dateFrom, dateTo } = b;
  for (const [name, d] of [['dateFrom', dateFrom], ['dateTo', dateTo]] as const) {
    if (typeof d !== 'string' || !DATE.test(d) || ymd(asDate(d)) !== d) throw new BadRequestException(`${name} must be a date, YYYY-MM-DD.`);
  }
  const from = dateFrom as string;
  const to = dateTo as string;
  if (from > to) throw new BadRequestException('dateFrom must be on or before dateTo.');
  const days = (asDate(to).getTime() - asDate(from).getTime()) / 86_400_000 + 1;
  if (days > MAX_DAYS) throw new BadRequestException(`A closure can be at most ${MAX_DAYS} days.`);
  const reason = typeof b.reason === 'string' ? b.reason.trim() : '';
  if (!reason) throw new BadRequestException('reason is required, e.g. "Tết".');
  if (reason.length > MAX_REASON) throw new BadRequestException(`reason must be at most ${MAX_REASON} characters.`);
  return { dateFrom: from, dateTo: to, reason };
}

/** Body { branchIds: number[] | null, dateFrom, dateTo, reason }. Throws 400 with a plain message. */
export function parseClosureCreate(body: unknown): ClosureCreate {
  const b = obj(body);
  const ids = b.branchIds ?? null;
  if (ids !== null) {
    if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isId)) {
      throw new BadRequestException('branchIds must be a list of branch ids, or null for every branch.');
    }
  }
  return { branchIds: ids === null ? null : [...new Set(ids as number[])], ...parseCommon(b) };
}

/** Body { branchId: number | null, dateFrom, dateTo, reason }. */
export function parseClosureUpdate(body: unknown): ClosureUpdate {
  const b = obj(body);
  const branchId = b.branchId ?? null;
  if (branchId !== null && !isId(branchId)) throw new BadRequestException('branchId must be a branch id, or null for every branch.');
  return { branchId: branchId as number | null, ...parseCommon(b) };
}

@Injectable()
export class ClosuresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: SummaryService,
  ) {}

  /** Every closure, newest start first; "every branch" ones before branch ones on the same day. */
  /** `store`: closures of that store and of the whole company. */
  async list(store?: number) {
    const rows = await this.prisma.branchClosure.findMany({
      where: store === undefined ? undefined : { OR: [{ branchId: null }, { branchId: store }] },
      include: { branch: { select: { code: true, name: true } } },
      orderBy: [{ dateFrom: 'desc' }, { branchId: { sort: 'asc', nulls: 'first' } }, { id: 'desc' }],
    });
    return rows.map((c) => ({
      id: c.id,
      branchId: c.branchId,
      branch: c.branch ?? null,
      dateFrom: ymd(c.dateFrom),
      dateTo: ymd(c.dateTo),
      reason: c.reason,
    }));
  }

  private async checkBranches(ids: number[]) {
    if (ids.length === 0) return;
    const found = await this.prisma.branch.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const known = new Set(found.map((b) => b.id));
    const missing = ids.filter((id) => !known.has(id));
    if (missing.length) throw new BadRequestException(`No branch with id ${missing.join(', ')}.`);
  }

  /** Rebuilds the summary for the closure's days that have data (none yet → nothing to do). */
  private rebuild(from: string, to: string) {
    return this.summary.rebuildData(from, to);
  }

  async create(input: ClosureCreate) {
    await this.checkBranches(input.branchIds ?? []);
    const data = { dateFrom: asDate(input.dateFrom), dateTo: asDate(input.dateTo), reason: input.reason };
    const ids = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, 'core.branch_closure');
      const scopes = input.branchIds ?? [null];
      const made: number[] = [];
      for (const branchId of scopes) made.push((await tx.branchClosure.create({ data: { ...data, branchId }, select: { id: true } })).id);
      return made;
    });
    const rebuilt = await this.rebuild(input.dateFrom, input.dateTo);
    return { ids, rebuilt };
  }

  async update(id: number, input: ClosureUpdate) {
    await this.checkBranches(input.branchId === null ? [] : [input.branchId]);
    const old = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, 'core.branch_closure');
      const found = await tx.branchClosure.findUnique({ where: { id } });
      if (!found) throw new NotFoundException(`No closure with id ${id}.`);
      await tx.branchClosure.update({
        where: { id },
        data: { branchId: input.branchId, dateFrom: asDate(input.dateFrom), dateTo: asDate(input.dateTo), reason: input.reason },
      });
      return found;
    });
    // The old days open again and the new days close: rebuild both ranges.
    await this.rebuild(ymd(old.dateFrom), ymd(old.dateTo));
    const rebuilt = await this.rebuild(input.dateFrom, input.dateTo);
    return { id, rebuilt };
  }

  async remove(id: number) {
    const old = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, 'core.branch_closure');
      const found = await tx.branchClosure.findUnique({ where: { id } });
      if (!found) throw new NotFoundException(`No closure with id ${id}.`);
      await tx.branchClosure.delete({ where: { id } });
      return found;
    });
    const rebuilt = await this.rebuild(ymd(old.dateFrom), ymd(old.dateTo));
    return { id, rebuilt };
  }
}
