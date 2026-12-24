// Turns readings into sổ thu lines, hóa đơn and customers. What a person has decided, and what is already confirmed, is never changed here.
import { Injectable } from '@nestjs/common';
import type { LedgerLine, Prisma } from '../generated/prisma/client.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type BillReading, check, dong, type PageReading, type Reason } from './check.js';

/** Older photos are settled: they are not compared again when new ones arrive. */
export const WINDOW_DAYS = 14;
/** The log of a hóa đơn that was only corrected. It says nothing about which line it belongs to, so it does not settle it. */
export const BILL_EDITED = 'edit';
/** The log of a hóa đơn that a person took back after removing it. From then on only a person joins it to a line. */
export const BILL_REOPENED = 'reopen';
type Tx = Prisma.TransactionClient;

/** The day a person set on the page wins over the day that was read. */
const withDate = (r: PageReading, saved: Date | null | undefined): PageReading => (saved ? { ...r, date: saved.toISOString().slice(0, 10) } : r);

/** Prices a person corrected win over what was read. */
function withPrices(r: BillReading, saved: { no: number; amount: number | null }[] = []): { reading: BillReading; edited: boolean } {
  let edited = false;
  const items = r.items.map((i, n) => {
    const s = saved.find((x) => x.no === n + 1);
    if (!s || s.amount === dong(i.amount)) return i;
    edited = true;
    return { ...i, amount: s.amount === null ? null : s.amount / 1000 };
  });
  return { reading: { ...r, items }, edited };
}

/** What is on a page now, in the shape of a reading: a hóa đơn read later finds a typed line, and another photo of the same page is noticed. */
export function asReading(page: { date: Date | null; lines: Pick<LedgerLine, 'rowNo' | 'plate' | 'phone' | 'bike' | 'work' | 'isBill' | 'cash' | 'transfer' | 'status'>[] }): PageReading {
  const thousands = (n: number | null) => (n === null ? null : n / 1000);
  return {
    date: page.date?.toISOString().slice(0, 10) ?? null,
    lines: page.lines.filter((l) => l.status !== 'removed').map((l) => ({ row: l.rowNo, plate: l.plate, bike: l.bike, service: l.work, is_bill: l.isBill, phone: l.phone, cash: thousands(l.cash), transfer: thousands(l.transfer), unclear: [] })),
    written_cash_total: null,
    written_transfer_total: null,
    written_income_total: null,
    written_expense_total: null,
  };
}

/** A real calendar day, or null. */
export function dayOf(s: string | null): Date | null {
  const d = s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null;
  return d && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s!) ? d : null;
}

/** Makes the customer and the bike if they are new. A name or a bike that is already there is kept. No plate = no bike. */
export async function keepCustomer(tx: Tx, c: { phone: string; plate: string | null; bike: string | null; name: string | null }): Promise<{ customerId: number; vehicleId: number | null }> {
  const customer = await tx.customer.upsert({ where: { phone: c.phone }, create: { phone: c.phone, name: c.name }, update: {} });
  if (c.name && !customer.name) await tx.customer.update({ where: { id: customer.id }, data: { name: c.name } });
  if (c.plate === null) return { customerId: customer.id, vehicleId: null };
  const key = { customerId: customer.id, plate: c.plate };
  const vehicle = await tx.vehicle.upsert({ where: { customerId_plate: key }, create: { ...key, bike: c.bike }, update: {} });
  if (c.bike && !vehicle.bike) await tx.vehicle.update({ where: { id: vehicle.id }, data: { bike: c.bike } });
  return { customerId: customer.id, vehicleId: vehicle.id };
}

@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  /** Checks a branch's recent photos together, because a late hóa đơn can settle an older line. Safe to run again. */
  async process(branchId: number, ready: ReadonlySet<number>, now = new Date()): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        await lockFor(tx, `photos.branch.${branchId}`);
        const found = await tx.photo.findMany({
          where: { branchId, skipped: false, kind: { not: null }, uploadedAt: { gte: new Date(now.getTime() - WINDOW_DAYS * 86_400_000) } },
          orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
          include: {
            reads: { where: { error: null }, orderBy: { id: 'asc' }, select: { kind: true, payload: true } },
            page: { include: { lines: { include: { _count: { select: { reviews: true } } } } } },
            bill: { include: { items: true, _count: { select: { reviews: { where: { action: { not: BILL_EDITED } } } } }, reviews: { where: { action: BILL_REOPENED }, take: 1, select: { id: true } } } },
          },
        });
        // Only what was read as the paper it is: sorting answers and readings from before a type change do not count.
        const photos = found.map((p) => ({ ...p, reads: p.reads.filter((r) => r.kind === p.kind).slice(0, 2) }));
        // Either saved before, or read completely now.
        const usable = photos.filter((p) => p.page?.byHand || (p.reads.length > 0 && (p.page || p.bill || ready.has(p.id))));
        const pages = usable.filter((p) => p.kind === 'so_thu').map((p) => {
          // What was typed wins, also over a reading that was under way at that moment.
          if (p.page?.byHand) return { ...p, first: asReading(p.page), second: null, typed: true };
          return { ...p, first: withDate(p.reads[0].payload as PageReading, p.page?.date), second: (p.reads[1]?.payload ?? null) as PageReading | null, typed: false };
        });
        /** Waits for a person: it must not be the second paper that lets a line pass by itself. */
        const reopened = (b: (typeof usable)[number]['bill']) => b !== null && b.status === 'draft' && b.lineId === null && b.reviews.length > 0;
        const bills = usable.filter((p) => p.kind === 'hoa_don' && p.bill?.status !== 'removed' && !reopened(p.bill)).map((p) => ({ ...p, ...withPrices(p.reads[0].payload as BillReading, p.bill?.items) }));
        /** Its price was typed by a person: no longer a second paper that proves the first, so its line is never confirmed by itself. */
        const edited = new Set(bills.filter((b) => b.edited).map((b) => b.id));

        const result = check(
          pages.map((p) => ({ photoId: p.id, uploadedAt: p.uploadedAt, first: p.first, second: p.second, typed: p.typed, saved: p.page ? { id: p.page.id, now: asReading({ ...p.page, date: null }) } : undefined })),
          bills.map((b) => ({ photoId: b.id, reading: b.reading })),
          await this.phonesOf(tx, pages.flatMap((p) => p.first.lines.map((l) => (l.plate ?? '').replace(/\D/g, '')))),
        );

        for (const l of result.lines) if (l.billPhotoId !== null && edited.has(l.billPhotoId) && !l.reasons.length) l.reasons.push('bill_edited');

        const nameOf = new Map(bills.map((b) => [b.id, b.reading.customer_name?.trim() || null]));
        /** The line a hóa đơn belongs to, by its photo, and whether that line counts. */
        const lineFor = new Map<number, { id: number; confirmed: boolean; removed: boolean }>();
        for (const p of pages) {
          const page =
            p.page ??
            (await tx.ledgerPage.create({
              data: {
                branchId,
                photoId: p.id,
                date: dayOf(p.first.date),
                writtenCash: dong(p.first.written_cash_total),
                writtenTransfer: dong(p.first.written_transfer_total),
                writtenIncome: dong(p.first.written_income_total),
                writtenExpense: dong(p.first.written_expense_total),
              },
            }));
          for (const l of result.lines.filter((x) => x.pagePhotoId === p.id)) {
            const old = p.page?.lines.find((x) => x.rowNo === l.rowNo);
            // Left out by the rule below, not by a person: looked at again, the first one may be gone.
            const byRule = old?.status === 'removed' && old.reasons.includes('already');
            const settled = old && (p.typed || (old.status !== 'draft' && !byRule) || old._count.reviews > 0);
            const confirm = l.reasons.length === 0;
            const open = l.reasons.includes('already') ? ('removed' as const) : ('draft' as const);
            let id = old?.id;
            if (!settled) {
              const state = { reasons: l.reasons, status: confirm ? ('confirmed' as const) : open, ...(confirm && { confirmedAt: now, ...(await keepCustomer(tx, { phone: l.phone!, plate: l.plate, bike: l.bike, name: nameOf.get(l.billPhotoId ?? 0) ?? null })) }) };
              if (id) await tx.ledgerLine.update({ where: { id }, data: state });
              else {
                const { rowNo, plate, phone, bike, work, isBill, cash, transfer } = l;
                ({ id } = await tx.ledgerLine.create({ data: { pageId: page.id, rowNo, plate, phone, bike, work, isBill, cash, transfer, ...state }, select: { id: true } }));
              }
            }
            if (l.billPhotoId !== null) lineFor.set(l.billPhotoId, { id: id!, confirmed: settled ? old.status === 'confirmed' : confirm, removed: old?.status === 'removed' });
          }
        }

        const open = bills.filter((b) => !b.bill || (b.bill.status === 'draft' && b.bill._count.reviews === 0));
        // One line has one hóa đơn: keep the settled ones, free the others before joining them again.
        const taken = new Set(bills.filter((b) => !open.includes(b)).map((b) => b.bill!.lineId));
        await tx.repairBill.updateMany({ where: { photoId: { in: open.map((b) => b.id) } }, data: { lineId: null } });
        for (const b of open) {
          const line = lineFor.get(b.id);
          const joined = line && !line.removed && !taken.has(line.id) ? line : undefined;
          let reasons: Reason[] = result.bills.find((x) => x.photoId === b.id)!.reasons;
          if (line && !joined) reasons = [line.removed ? 'not_in_ledger' : 'two_bills'];
          const state = { lineId: joined?.id ?? null, reasons, status: joined?.confirmed && reasons.length === 0 ? ('confirmed' as const) : ('draft' as const) };
          if (b.bill) await tx.repairBill.update({ where: { id: b.bill.id }, data: state });
          else {
            const r = b.reading;
            await tx.repairBill.create({
              data: {
                branchId,
                photoId: b.id,
                serial: r.serial,
                date: dayOf(r.date),
                plate: r.plate?.replace(/\D/g, '') || null,
                phone: r.phone?.replace(/\D/g, '') || null,
                bike: r.bike,
                customerName: nameOf.get(b.id),
                writtenTotal: dong(r.written_total),
                notes: r.notes,
                items: { create: r.items.map((i, n) => ({ no: n + 1, work: i.work, amount: dong(i.amount) })) },
                ...state,
              },
            });
          }
        }
      },
      { timeout: 60_000 },
    );
  }

  private async phonesOf(tx: Tx, plates: string[]): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    const known = await tx.vehicle.findMany({ where: { plate: { in: [...new Set(plates.filter(Boolean))] } }, select: { plate: true, customer: { select: { phone: true } } } });
    for (const v of known) out.set(v.plate, [...(out.get(v.plate) ?? []), v.customer.phone]);
    return out;
  }
}
