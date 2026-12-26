// Turns readings into sổ thu lines, hóa đơn and customers. What a person has decided, and what is already confirmed, is never changed here.
import { Injectable } from '@nestjs/common';
import type { LedgerLine, Prisma } from '../generated/prisma/client.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { billDate, type BillReading, check, dong, oneOff, type PageReading, type Reason, type Who, withAdded } from './check.js';

/** Older photos are settled: they are not compared again when new ones arrive. */
export const WINDOW_DAYS = 14;
/** The log of a hóa đơn that was only corrected. It says nothing about which line it belongs to, so it does not settle it. */
export const BILL_EDITED = 'edit';
/** The log of a hóa đơn that a person took back after removing it. From then on only a person joins it to a line. */
export const BILL_REOPENED = 'reopen';
/** The log of what the software filled in or corrected by itself, without a user. It settles nothing. */
export const AUTO = 'auto';
type Tx = Prisma.TransactionClient;
type Fields = Record<string, string | number | null>;

/** Writes down what the software changed: from what was read (or saved) to what is saved now. */
export async function logAuto(tx: Tx, of: { lineId: number } | { billId: number }, was: Fields, now: Fields): Promise<void> {
  const changes = Object.fromEntries(Object.keys(now).filter((k) => (was[k] ?? null) !== now[k]).map((k) => [k, [was[k] ?? null, now[k]]]));
  if (Object.keys(changes).length) await tx.reviewLog.create({ data: { ...of, action: AUTO, changes } });
}
const ymd = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const who = ({ plate, phone, bike }: Who): Fields => ({ plate, phone, bike });

/** The day a person set on the page wins over the day that was read. */
const withDate = (r: PageReading, saved: Date | null | undefined): PageReading => (saved ? { ...r, date: saved.toISOString().slice(0, 10) } : r);

/** Digits only, as it is saved. */
const digits = (s: string | null) => s?.replace(/\D/g, '') || null;

/** What a person corrected on a hóa đơn (prices, day, plate) wins over what was read. */
function withEdits(reads: BillReading[], uploadedAt: Date, bill: { date: Date | null; plate: string | null; items: { no: number; amount: number | null }[]; reviews: { action: string; changes: unknown }[] } | null): { reading: BillReading; edited: boolean; typed: ReadonlySet<string>; unsureDate: boolean; wrongDate: string | null; plates: (string | null)[] } {
  const raw = reads[0];
  const day = billDate(reads.map((x) => x.date), uploadedAt);
  const plates = reads.slice(1).map((x) => x.plate);
  if (!bill) return { reading: { ...withAdded(raw), date: day.date }, edited: false, typed: new Set(), unsureDate: day.unsure, wrongDate: day.wrong, plates };
  const { items: saved } = bill;
  // The log tells: what is saved can also have been corrected by the software, and that is worked out again each time.
  const typed = new Set(bill.reviews.filter((x) => x.action === BILL_EDITED).flatMap((x) => Object.keys((x.changes as object | null) ?? {})));
  // A person who corrected the prices before the added works were understood has perhaps put them in already.
  const r = saved.length <= raw.items.length && [...typed].some((k) => k.startsWith('amount ')) ? raw : withAdded(raw);
  const date = typed.has('date') ? ymd(bill.date) : day.date;
  const plate = typed.has('plate') ? bill.plate : r.plate;
  let edited = typed.has('date') || typed.has('plate');
  const items = r.items.map((i, n) => {
    const s = saved.find((x) => x.no === n + 1);
    // Empty although it can be read now, and nobody emptied it: saved before full đồng was understood.
    if (!s || s.amount === dong(i.amount) || (s.amount === null && !typed.has(`amount ${s.no}`))) return i;
    edited = true;
    return { ...i, amount: s.amount === null ? null : s.amount / 1000 };
  });
  return { reading: { ...r, date, plate, items }, edited, typed, unsureDate: day.unsure && !typed.has('date'), wrongDate: day.wrong, plates: typed.has('plate') ? [] : plates };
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
            page: { include: { lines: { include: { _count: { select: { reviews: { where: { action: { not: AUTO } } } } } } } } },
            bill: { include: { items: true, _count: { select: { reviews: { where: { action: { notIn: [BILL_EDITED, AUTO] } } } } }, reviews: { where: { action: { in: [BILL_REOPENED, BILL_EDITED] } }, select: { action: true, changes: true } } } },
          },
        });
        // Only what was read as the paper it is: sorting answers and readings from before a type change do not count.
        const photos = found.map((p) => ({ ...p, reads: p.reads.filter((r) => r.kind === p.kind).slice(0, 2) }));
        // Either saved before, or read completely now.
        const usable = photos.filter((p) => p.page?.byHand || (p.reads.length > 0 && (p.page || p.bill || ready.has(p.id))));
        const pages = usable.filter((p) => p.kind === 'so_thu').map((p) => {
          // What was typed wins, also over a reading that was under way at that moment.
          if (p.page?.byHand) return { ...p, first: asReading(p.page), second: null, typed: true, dated: true };
          const read = p.reads[0].payload as PageReading;
          // Another day than the one that was read: a person chose it, or its hóa đơn told it.
          const dated = Boolean(p.page?.date) && p.page!.date!.getTime() !== dayOf(read.date)?.getTime();
          return { ...p, dated, first: withDate(read, p.page?.date), second: (p.reads[1]?.payload ?? null) as PageReading | null, typed: false };
        });
        /** Waits for a person: it must not be the second paper that lets a line pass by itself. */
        const reopened = (b: (typeof usable)[number]['bill']) => b !== null && b.status === 'draft' && b.lineId === null && b.reviews.some((r) => r.action === BILL_REOPENED);
        const bills = usable.filter((p) => p.kind === 'hoa_don' && p.bill?.status !== 'removed' && !reopened(p.bill)).map((p) => ({ ...p, ...withEdits(p.reads.map((r) => r.payload as BillReading), p.uploadedAt, p.bill) }));
        /** Something on it was typed by a person: no longer a second paper that proves the first, so its line is never confirmed by itself. */
        const edited = new Set(bills.filter((b) => b.edited).map((b) => b.id));

        const known = await this.known(tx, [...pages.flatMap((p) => p.first.lines), ...bills.map((b) => b.reading)].map((x) => digits(x.plate)));
        const result = check(
          pages.map((p) => ({ photoId: p.id, uploadedAt: p.uploadedAt, first: p.first, second: p.second, dated: p.dated, typed: p.typed, saved: p.page ? { id: p.page.id, now: asReading({ ...p.page, date: null }) } : undefined })),
          bills.map((b) => ({ photoId: b.id, reading: b.reading, uploadedAt: b.uploadedAt, unsureDate: b.unsureDate, typedDate: b.typed.has('date'), plates: b.plates })),
          known.phones,
          known.bikes,
        );

        for (const l of result.lines) if (l.billPhotoId !== null && edited.has(l.billPhotoId) && !l.reasons.length) l.reasons.push('bill_edited');

        const nameOf = new Map(bills.map((b) => [b.id, b.reading.customer_name?.trim() || null]));
        /** The line a hóa đơn belongs to, by its photo, and whether that line counts. */
        const lineFor = new Map<number, { id: number; confirmed: boolean; removed: boolean; date: Date | null; settled: Who | null }>();
        for (const p of pages) {
          const date = dayOf(result.pages.find((x) => x.photoId === p.id)!.date);
          const written = {
            writtenCash: dong(p.first.written_cash_total),
            writtenTransfer: dong(p.first.written_transfer_total),
            writtenIncome: dong(p.first.written_income_total),
            writtenExpense: dong(p.first.written_expense_total),
          };
          // Totals that could not be understood when the page was saved.
          const late = p.page && !p.typed ? Object.fromEntries(Object.entries(written).filter(([k, n]) => n !== null && p.page![k as keyof typeof written] === null)) : {};
          const fill = { ...(p.page && !p.page.date && date && { date }), ...late };
          if (p.page && Object.keys(fill).length) await tx.ledgerPage.update({ where: { id: p.page.id }, data: fill });
          const page =
            p.page ??
            (await tx.ledgerPage.create({
              data: {
                branchId,
                photoId: p.id,
                date,
                ...written,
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
              const customer = confirm && l.phone ? await keepCustomer(tx, { phone: l.phone, plate: l.plate, bike: l.bike, name: nameOf.get(l.billPhotoId ?? 0) ?? null }) : {};
              // The money too: what is saved is what was read, and that can be understood better by now.
              const state = { plate: l.plate, phone: l.phone, bike: l.bike, cash: l.cash, transfer: l.transfer, reasons: l.reasons, status: confirm ? ('confirmed' as const) : open, ...(confirm && { confirmedAt: now, ...customer }) };
              if (id) await tx.ledgerLine.update({ where: { id }, data: state });
              else {
                const { rowNo, work, isBill } = l;
                ({ id } = await tx.ledgerLine.create({ data: { pageId: page.id, rowNo, work, isBill, ...state }, select: { id: true } }));
              }
              await logAuto(tx, { lineId: id }, old ? { ...who(old), cash: old.cash, transfer: old.transfer } : { ...who(l.read), cash: l.cash, transfer: l.transfer }, { ...who(l), cash: l.cash, transfer: l.transfer });
            }
            if (l.billPhotoId !== null) lineFor.set(l.billPhotoId, { id: id!, confirmed: settled ? old.status === 'confirmed' : confirm, removed: old?.status === 'removed', date, settled: settled ? old : null });
          }
        }

        const open = bills.filter((b) => !b.bill || (b.bill.status === 'draft' && b.bill._count.reviews === 0));
        // One line has one hóa đơn: keep the settled ones, free the others before joining them again.
        const taken = new Set(bills.filter((b) => !open.includes(b)).map((b) => b.bill!.lineId));
        await tx.repairBill.updateMany({ where: { photoId: { in: open.map((b) => b.id) } }, data: { lineId: null } });
        for (const b of open) {
          const line = lineFor.get(b.id);
          const found = result.bills.find((x) => x.photoId === b.id)!;
          /** Its line counts already and the money differs: kept among the loose ones, or nobody would see it. */
          const unseen = found.look && line?.confirmed && found.reasons.length > 0;
          const joined = line && !line.removed && !taken.has(line.id) && !unseen ? line : undefined;
          let reasons: Reason[] = found.reasons;
          if (line && !joined) reasons = unseen ? ['bill_amount', 'not_in_ledger'] : [line.removed ? 'not_in_ledger' : 'two_bills'];
          const settled = joined?.confirmed && reasons.length === 0;
          const state = { lineId: joined?.id ?? null, reasons, status: settled ? ('confirmed' as const) : ('draft' as const) };
          // The same visit as its line: the software fills in and corrects what was misread. What a person settled on the line wins over its reading.
          const read = { plate: digits(b.reading.plate), phone: digits(b.reading.phone), bike: b.reading.bike };
          const fixed = joined ? found.fixed : null;
          const by = joined?.settled;
          // What a person typed on the hóa đơn stays, also when it was emptied.
          const plate = b.typed.has('plate') ? read.plate : by ? (found.plate === null || oneOff(found.plate, by.plate) ? by.plate : found.plate) : (fixed?.plate ?? read.plate);
          const now = { plate, phone: fixed && !by ? fixed.phone : read.phone, bike: fixed && !by ? fixed.bike : read.bike };
          const date = b.typed.has('date') ? b.reading.date : (fixed?.date ?? b.reading.date);
          const saved = { ...now, date: dayOf(date) };
          if (b.bill) {
            const billId = b.bill.id;
            const writtenTotal = b.bill.writtenTotal ?? dong(b.reading.written_total);
            const raw = b.reads[0].payload as BillReading;
            const added = b.reading.items.map((i, n) => ({ no: n + 1, work: i.work, amount: dong(i.amount) })).slice(raw.items.length).filter((i) => !b.bill!.items.some((x) => x.no === i.no));
            // The words that became items leave the notes, unless a person has changed those.
            const notes = added.length && b.bill.notes === raw.notes ? { notes: b.reading.notes } : {};
            await tx.repairBill.update({ where: { id: billId }, data: { ...state, ...saved, writtenTotal, ...notes, ...(added.length && { items: { create: added } }) } });
            const prices: Fields = Object.fromEntries(added.map((i) => [`amount ${i.no}`, i.amount]));
            for (const { no, amount: had } of b.bill.items) {
              const amount = dong(b.reading.items[no - 1]?.amount ?? null);
              if (had !== null || amount === null || b.typed.has(`amount ${no}`)) continue;
              await tx.repairBillItem.update({ where: { billId_no: { billId, no } }, data: { amount } });
              prices[`amount ${no}`] = amount;
            }
            await logAuto(tx, { billId }, { ...who(b.bill), date: ymd(b.bill.date), writtenTotal: b.bill.writtenTotal ?? null }, { ...now, date: ymd(saved.date), writtenTotal, ...prices });
          }
          else {
            const r = b.reading;
            const { id } = await tx.repairBill.create({
              data: {
                branchId,
                photoId: b.id,
                serial: r.serial,
                customerName: nameOf.get(b.id),
                writtenTotal: dong(r.written_total),
                notes: r.notes,
                items: { create: r.items.map((i, n) => ({ no: n + 1, work: i.work, amount: dong(i.amount) })) },
                ...state,
                ...saved,
              },
              select: { id: true },
            });
            await logAuto(tx, { billId: id }, { ...read, plate: found.plate ?? read.plate, date: b.wrongDate ?? ymd(dayOf(r.date)) }, { ...now, date: ymd(saved.date) });
          }
        }
      },
      { timeout: 60_000 },
    );
  }

  /** Customers with these plates: their phones by plate, and the bike by "plate phone". */
  private async known(tx: Tx, plates: (string | null)[]): Promise<{ phones: Map<string, string[]>; bikes: Map<string, string> }> {
    const phones = new Map<string, string[]>();
    const bikes = new Map<string, string>();
    const known = await tx.vehicle.findMany({ where: { plate: { in: [...new Set(plates.filter((p) => p !== null))] } }, select: { plate: true, bike: true, customer: { select: { phone: true } } } });
    for (const v of known) {
      phones.set(v.plate, [...(phones.get(v.plate) ?? []), v.customer.phone]);
      if (v.bike) bikes.set(`${v.plate} ${v.customer.phone}`, v.bike);
    }
    return { phones, bikes };
  }
}
