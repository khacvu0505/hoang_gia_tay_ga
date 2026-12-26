// Duyệt sổ thu: a person settles the lines the rules could not. Only here can a person turn a Draft into revenue; every step is logged.
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { LedgerLine, Prisma, RepairBill } from '../generated/prisma/client.js';
import { lockFor } from '../prisma/lock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { almostSame, isPhone, oneOff, pageBefore } from './check.js';
import { Drive, DriveError } from './drive.js';
import { pictureOf } from './picture.js';
import { asReading, AUTO, BILL_EDITED, BILL_REOPENED, dayOf, keepCustomer, LedgerService, logAuto, WINDOW_DAYS } from './ledger.service.js';

type Tx = Prisma.TransactionClient;
export type LineInput = { plate: string | null; phone: string | null; bike: string | null; work: string | null; cash: number | null; transfer: number | null; billId: number | null; replaces?: number | null };
/** `date`, `plate`: left out = not touched, null = not written on the paper. */
export type BillInput = { items: { no: number; work: string | null; amount: number | null }[]; notes: string | null; date?: Date | null; plate?: string | null };
type Who = { userId: number };

const MAX_DONG = 500_000_000;
const MAX_TEXT = 300;
/** On a hóa đơn: one item can hold the names of a whole service package. */
const MAX_BILL_TEXT = 1000;
/** Shown inside our own site: only real pictures, never a file type that can carry a script (SVG). */
const SHOWN = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'];
/** Reasons that point to a page sent before. */
const SENT_BEFORE = ['page_twice', 'already', 'changed', 'new_line'];
/** Written without the province part. */
const PLATE = /^\d{4,5}$/;
const NOT_FOUND = 'Không tìm thấy mục này.';
/** Approving means comparing with the picture, so sample rows without one are not shown here. */
const FROM_PHOTO = { photoId: { not: null } };
/** Pages someone still has to work on: a line waits, or a page to type by hand has no line yet. */
const OPEN_PAGE = { OR: [{ lines: { some: { status: 'draft' as const } } }, { byHand: true, lines: { none: {} } }] };
/** Looked at, but not surely one of the two papers: a person says which, on Duyệt sổ thu. */
export const UNSURE = { kind: null, skipped: false, page: null, bill: null, reads: { some: { kind: null, error: null } } };
/** 22 branches send about 22 pages a day: the newest ones that are done are enough to look back at. */
export const DONE_SHOWN = 300;
/** To take one back that was removed by mistake: that is noticed soon. */
const REMOVED_SHOWN = 100;
/** Also the approvals of a person: after one, nothing about the line is unsure any more. */
const BY_ANYONE = { where: { action: { in: [AUTO, 'confirm'] } }, orderBy: { id: 'asc' as const }, select: { action: true, changes: true } };
/** The logs of what the software filled in or corrected. */
const BY_SOFTWARE = { where: { action: AUTO }, orderBy: { id: 'asc' as const }, select: { changes: true } };
const ymd = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

// ---------- what the page sends ----------

function textOf(v: unknown, max = MAX_TEXT): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string' || v.length > max) throw new BadRequestException('Nội dung quá dài hoặc không đúng.');
  return v.trim() || null;
}
function moneyOf(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > MAX_DONG) throw new BadRequestException('Số tiền chưa đúng.');
  return v || null;
}
const idOf = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new BadRequestException('Mã không đúng.');
  return v;
};

export function parseLine(body: unknown): LineInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const plate = textOf(b.plate)?.replace(/[\s.-]/g, '') ?? null;
  const phone = textOf(b.phone)?.replace(/[\s.-]/g, '') ?? null;
  return { plate, phone, bike: textOf(b.bike), work: textOf(b.work), cash: moneyOf(b.cash), transfer: moneyOf(b.transfer), billId: b.billId === null || b.billId === undefined ? null : idOf(b.billId), replaces: b.replaces === null || b.replaces === undefined ? null : idOf(b.replaces) };
}
/** The number of a new line, next to its content. */
export const parseRowNo = (body: unknown): number => idOf((body as { rowNo?: unknown } | null | undefined)?.rowNo);
/** What a hóa đơn says, corrected against its photo. Money in đồng; null = nothing written, 0 = free. */
export function parseBill(body: unknown, now = Date.now()): BillInput {
  const { items, notes, date, plate } = (body ?? {}) as { items?: unknown; notes?: unknown; date?: unknown; plate?: unknown };
  if (!Array.isArray(items) || items.length > 100) throw new BadRequestException('Nội dung hóa đơn chưa đúng.');
  const out = items.map((x: unknown) => {
    const i = (x ?? {}) as { no?: unknown; work?: unknown; amount?: unknown };
    const amount = i.amount === 0 ? 0 : moneyOf(i.amount);
    if (amount !== null && amount % 1000 !== 0) throw new BadRequestException('Số tiền phải tròn nghìn đồng.');
    return { no: idOf(i.no), work: textOf(i.work, MAX_BILL_TEXT), amount };
  });
  if (new Set(out.map((i) => i.no)).size !== out.length) throw new BadRequestException('Nội dung hóa đơn chưa đúng.');
  const cleanPlate = textOf(plate)?.replace(/[\s.-]/g, '') || null;
  if (cleanPlate !== null && !PLATE.test(cleanPlate)) throw new BadRequestException('Biển số cần 4 hoặc 5 số cuối.');
  return {
    items: out,
    notes: textOf(notes, MAX_BILL_TEXT),
    ...(date !== undefined && { date: date === null ? null : dayWithin(date, 'hóa đơn', now) }),
    ...(plate !== undefined && { plate: cleanPlate }),
  };
}
export function parseIds(body: unknown): number[] {
  const ids = (body as { ids?: unknown } | null | undefined)?.ids;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200) throw new BadRequestException('Chưa chọn dòng nào.');
  return [...new Set(ids.map(idOf))];
}
/** Not in the future, and not a year typed wrong. */
export const parseDate = (body: unknown, now = Date.now()): Date => dayWithin((body as { date?: unknown } | null | undefined)?.date, 'trang sổ', now);
function dayWithin(text: unknown, of: string, now: number): Date {
  const day = dayOf(typeof text === 'string' ? text : null);
  if (!day) throw new BadRequestException('Ngày chưa đúng.');
  const age = now + 7 * 3_600_000 - day.getTime();
  if (age < 0) throw new BadRequestException(`Ngày của ${of} không thể ở tương lai.`);
  if (age > 366 * 86_400_000) throw new BadRequestException(`Ngày của ${of} đang là ${ymd(day)!.split('-').reverse().join('/')}, đã quá 1 năm. Hãy xem lại năm.`);
  return day;
}

/** What still stops this line from being counted, in words; null = nothing. A phone or a plate may be missing: then no customer or bike is made. */
function stops(l: Pick<LineInput, 'plate' | 'phone' | 'cash' | 'transfer'>): string | null {
  if (!((l.cash ?? 0) + (l.transfer ?? 0) > 0)) return 'chưa có số tiền';
  if (l.phone !== null && !isPhone(l.phone)) return 'số điện thoại chưa đúng (10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09)';
  if (l.plate !== null && !PLATE.test(l.plate)) return 'biển số cần 4 hoặc 5 số cuối';
  return null;
}

@Injectable()
export class ReviewService {
  private readonly log = new Logger('Review');

  constructor(
    private readonly prisma: PrismaService,
    private readonly drive: Drive,
    private readonly ledger: LedgerService,
  ) {}

  // ---------- look ----------

  /** For the menu: `todo` = sổ thu pages that still wait, however many lines, as in the list (user, 25/12), and photos to sort by hand (26/12). `any` = there is something to show at all. */
  async count() {
    const [todo, pages, bills, unsure] = await Promise.all([
      this.prisma.ledgerPage.count({ where: { ...FROM_PHOTO, ...OPEN_PAGE } }),
      this.prisma.ledgerPage.count({ where: FROM_PHOTO }),
      this.prisma.repairBill.count({ where: FROM_PHOTO }),
      this.prisma.photo.count({ where: UNSURE }),
    ]);
    return { todo: todo + unsure, any: pages + bills + unsure > 0 };
  }

  /** Every page that still waits, however old, and the newest that are done. `billsTotal`: `bills` holds only the newest of them. `removedBills`: the newest a person left out. */
  async list() {
    const branch = { select: { code: true, name: true } };
    const include = { branch, photo: { select: { uploadedAt: true } }, lines: { select: { status: true, reasons: true, cash: true, transfer: true } } } as const;
    const loose = { lineId: null, status: 'draft' as const, ...FROM_PHOTO };
    const [open, done, bills, billsTotal, removed] = await Promise.all([
      this.prisma.ledgerPage.findMany({ where: { ...FROM_PHOTO, ...OPEN_PAGE }, orderBy: { id: 'desc' }, include }),
      this.prisma.ledgerPage.findMany({ where: { ...FROM_PHOTO, NOT: OPEN_PAGE }, orderBy: { id: 'desc' }, take: DONE_SHOWN, include }),
      this.prisma.repairBill.findMany({ where: loose, orderBy: { id: 'desc' }, take: 300, include: { branch, items: { orderBy: { no: 'asc' } } } }),
      this.prisma.repairBill.count({ where: loose }),
      this.prisma.repairBill.findMany({ where: { ...FROM_PHOTO, status: 'removed' }, orderBy: { id: 'desc' }, take: REMOVED_SHOWN, include: { branch, items: { orderBy: { no: 'asc' } } } }),
    ]);
    return {
      pages: [...open, ...done].map((p) => {
        const of = (s: string) => p.lines.filter((l) => l.status === s);
        const money = (s: string) => of(s).reduce((t, l) => t + (l.cash ?? 0) + (l.transfer ?? 0), 0);
        return { id: p.id, branch: p.branch, byHand: p.byHand, date: ymd(p.date), uploadedAt: p.photo!.uploadedAt, draft: of('draft').length, confirmed: of('confirmed').length, draftMoney: money('draft'), confirmedMoney: money('confirmed'), same: isSame(p.lines) };
      }),
      bills: bills.map((b) => ({ ...billView(b), branch: b.branch })),
      billsTotal,
      removedBills: removed.map((b) => ({ ...billView(b), branch: b.branch })),
    };
  }

  async page(id: number) {
    const p = await this.prisma.ledgerPage.findFirst({
      where: { id, ...FROM_PHOTO },
      include: { branch: { select: { code: true, name: true } }, photo: { select: { uploadedAt: true } }, lines: { orderBy: { rowNo: 'asc' }, include: { reviews: BY_ANYONE, bill: { include: { items: { orderBy: { no: 'asc' } }, reviews: BY_SOFTWARE } } } } },
    });
    if (!p) throw new NotFoundException(NOT_FOUND);
    // Hóa đơn of this store that no line has yet: the person can pick the right one.
    const free = await this.prisma.repairBill.findMany({ where: { branchId: p.branchId, lineId: null, status: 'draft', ...FROM_PHOTO }, orderBy: { id: 'desc' }, take: 100, include: { items: { orderBy: { no: 'asc' } } } });
    const alike = await this.alike(p.lines);
    const before = await this.before(p);
    const sentBefore = await this.sentBefore(p);
    const elsewhere = await this.elsewhere(p);
    // Typing a page that was read already from another photo would count its money twice. A day can have two pages, so it is only said.
    const twin = p.byHand && p.date ? await this.prisma.ledgerPage.findFirst({ where: { branchId: p.branchId, date: p.date, id: { not: id }, lines: { some: { status: { not: 'removed' } } }, ...FROM_PHOTO }, select: { id: true } }) : null;
    return {
      id: p.id,
      branch: p.branch,
      photoId: p.photoId,
      byHand: p.byHand,
      twin: twin?.id ?? null,
      sentBefore,
      elsewhere,
      date: ymd(p.date),
      uploadedAt: p.photo!.uploadedAt,
      written: { cash: p.writtenCash, transfer: p.writtenTransfer, income: p.writtenIncome, expense: p.writtenExpense },
      lines: p.lines.map(({ id, rowNo, plate, phone, bike, work, isBill, cash, transfer, status, reasons, customerId, bill, reviews: logs }) => {
        const reviews = logs.filter((r) => r.action !== 'confirm');
        const near = alike.get(id) ?? null;
        // Asked about when the photo was read, but no known phone is close to it now: nothing to compare.
        return { id, rowNo, plate, phone, bike, work, isBill, cash, transfer, status, reasons: near ? reasons : reasons.filter((r) => r !== 'other_phone'), near, before: before.get(id) ?? null, customerId, bill: bill && billView(bill), unsurePlate: bill && reviews.length === logs.length && status !== 'removed' && !reasons.includes('bill_plate') ? otherPlate(plate, bill) : null, auto: [...corrected('line', reviews, { plate, phone, bike }), ...(bill ? corrected('bill', bill.reviews, { plate: bill.plate, phone: bill.phone, bike: bill.bike, date: ymd(bill.date) }) : [])] };
      }),
      freeBills: free.map(billView),
    };
  }

  /** For lines asked about because of the phone: the known customer with that plate and almost that phone, by line. */
  private async alike(lines: LedgerLine[]): Promise<Map<number, { phone: string; bike: string | null }>> {
    const asked = lines.filter((l) => l.status === 'draft' && l.plate && l.phone && l.reasons.includes('other_phone'));
    const out = new Map<number, { phone: string; bike: string | null }>();
    if (!asked.length) return out;
    const known = await this.prisma.vehicle.findMany({ where: { plate: { in: asked.map((l) => l.plate!) } }, orderBy: { id: 'desc' }, select: { plate: true, bike: true, customer: { select: { phone: true } } } });
    for (const l of asked) {
      const same = known.filter((v) => v.plate === l.plate);
      const near = same.some((v) => v.customer.phone === l.phone) ? undefined : same.find((v) => almostSame(v.customer.phone, l.phone!));
      if (near) out.set(l.id, { phone: near.customer.phone, bike: near.bike });
    }
    return out;
  }

  /** For lines that a page sent before has with another amount: that line, so a person can choose. */
  private async before(p: { id: number; branchId: number; date: Date | null; lines: LedgerLine[] }): Promise<Map<number, { id: number; amount: number }>> {
    const out = new Map<number, { id: number; amount: number }>();
    const asked = p.lines.filter((l) => l.status === 'draft' && l.reasons.includes('changed'));
    if (!asked.length) return out;
    const others = await this.prisma.ledgerLine.findMany({ where: { status: { not: 'removed' }, page: { branchId: p.branchId, date: p.date, id: { not: p.id }, ...FROM_PHOTO } }, orderBy: { id: 'asc' } });
    // The ones that are on this page too, with the same amount, are not what this line is about.
    const amount = (l: LedgerLine) => (l.cash ?? 0) + (l.transfer ?? 0);
    const same = (a: LedgerLine, b: LedgerLine) => (a.plate !== null && a.plate === b.plate) || (a.phone !== null && a.phone === b.phone);
    for (const l of p.lines.filter((x) => x.reasons.includes('already'))) {
      const at = others.findIndex((o) => same(o, l) && amount(o) === amount(l));
      if (at >= 0) others.splice(at, 1);
    }
    for (const l of asked) {
      const at = others.findIndex((o) => same(o, l));
      if (at >= 0) out.set(l.id, { id: others[at].id, amount: amount(others.splice(at, 1)[0]) });
    }
    return out;
  }

  /** For a page that the check found to be sent before: that page. The lines only say so, so the pages are compared again. */
  private async sentBefore(p: { id: number; branchId: number; date: Date | null; writtenIncome: number | null; photo: { uploadedAt: Date } | null; lines: LedgerLine[] }): Promise<{ id: number; date: string | null; uploadedAt: Date } | null> {
    if (!p.lines.some((l) => l.reasons.some((r) => SENT_BEFORE.includes(r)))) return null;
    const since = new Date(p.photo!.uploadedAt.getTime() - WINDOW_DAYS * 86_400_000);
    // As in the check: what was typed comes first, then what was saved first.
    const others = await this.prisma.ledgerPage.findMany({
      where: { branchId: p.branchId, id: { not: p.id }, OR: [{ byHand: true }, { id: { lt: p.id } }], photo: { uploadedAt: { gte: since } } },
      orderBy: { id: 'asc' },
      include: { photo: { select: { uploadedAt: true } }, lines: { orderBy: { rowNo: 'asc' } } },
    });
    const read = (x: { date: Date | null; writtenIncome: number | null; lines: LedgerLine[] }) => ({ ...asReading(x), written_income_total: x.writtenIncome === null ? null : x.writtenIncome / 1000 });
    // This page as it is on the paper: its lines may have been left out already.
    const page = read({ ...p, lines: p.lines.map((l) => ({ ...l, status: 'draft' as const })) });
    const found = pageBefore(page, others.map((o) => ({ id: o.id, date: ymd(o.date), uploadedAt: o.photo!.uploadedAt, first: read(o), now: read(o) })));
    return found && { id: found.id, date: found.date, uploadedAt: found.uploadedAt };
  }

  /**
   * Waiting lines without a hóa đơn, whose hóa đơn (same plate, same money) came in at another branch: the same picture is only taken once,
   * so without this the page would say it was never sent. By the page it is on there; approving both would count the money twice.
   */
  private async elsewhere(p: { branchId: number; photo: { uploadedAt: Date } | null; lines: (LedgerLine & { bill: unknown })[] }): Promise<{ branch: string; pageId: number | null; date: string | null; lineIds: number[] }[]> {
    const amount = (l: LedgerLine) => (l.cash ?? 0) + (l.transfer ?? 0);
    const asked = p.lines.filter((l) => l.status === 'draft' && !l.bill && l.plate && amount(l) > 0);
    if (!asked.length) return [];
    const [at, window] = [p.photo!.uploadedAt.getTime(), WINDOW_DAYS * 86_400_000];
    const bills = await this.prisma.repairBill.findMany({
      where: { branchId: { not: p.branchId }, status: { not: 'removed' }, plate: { in: asked.map((l) => l.plate!) }, photo: { uploadedAt: { gte: new Date(at - window), lte: new Date(at + window) } } },
      orderBy: { id: 'asc' },
      include: { items: true, branch: { select: { code: true } }, line: { select: { page: { select: { id: true, date: true } } } } },
    });
    const out = new Map<string, { branch: string; pageId: number | null; date: string | null; lineIds: number[] }>();
    for (const l of asked) {
      const b = bills.find((x) => x.plate === l.plate && billTotal(x) === amount(l));
      if (!b) continue;
      const page = b.line?.page;
      const key = `${b.branch.code} ${page?.id ?? ''}`;
      const found = out.get(key) ?? { branch: b.branch.code, pageId: page?.id ?? null, date: ymd(page?.date ?? null), lineIds: [] };
      found.lineIds.push(l.id);
      out.set(key, found);
    }
    return [...out.values()];
  }

  async image(photoId: number): Promise<{ data: Buffer; type: string }> {
    const p = await this.prisma.photo.findFirst({ where: { id: photoId }, select: { id: true, driveId: true, mimeType: true } });
    if (!p || !SHOWN.includes(p.mimeType)) throw new NotFoundException('Không có ảnh này.');
    try {
      const data = await pictureOf(this.prisma, this.drive, p);
      if (data) return { data, type: p.mimeType };
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      throw new ConflictException(e.message);
    }
    throw new NotFoundException('Ảnh không còn trên Drive.');
  }

  // ---------- type by hand ----------

  /** The software cannot read this photo now: a person types the page from it. From here on the photo is not read any more. */
  async typePage(photoId: number): Promise<{ id: number }> {
    const photo = await this.prisma.photo.findFirst({ where: { id: photoId, skipped: false }, select: { branchId: true } });
    if (!photo) throw new NotFoundException('Không có ảnh này.');
    let id = 0;
    await this.locked(photo.branchId, async (tx) => {
      const p = await tx.photo.findUniqueOrThrow({ where: { id: photoId }, select: { branchId: true, skipped: true, page: { select: { id: true } }, bill: { select: { id: true } } } });
      if (p.skipped || p.branchId !== photo.branchId) throw new ConflictException('Ảnh này vừa được thay đổi. Tải lại trang để xem.');
      if (p.bill) throw new ConflictException('Ảnh này là hóa đơn, phần mềm đã đọc xong.');
      // Read, or opened by someone else, in the meantime: go to that page.
      if (p.page) return void (id = p.page.id);
      await tx.photo.update({ where: { id: photoId }, data: { kind: 'so_thu' } });
      ({ id } = await tx.ledgerPage.create({ data: { branchId: p.branchId, photoId, byHand: true }, select: { id: true } }));
    });
    return { id };
  }

  /** Counts at once: a person wrote it. `rowNo` = the number the person saw, so a line sent twice, or by two people, is not two lines. */
  async addLine(pageId: number, rowNo: number, input: LineInput, who: Who): Promise<{ id: number }> {
    const { branchId } = await this.typed(pageId);
    let id = 0;
    await this.locked(branchId, async (tx) => {
      const page = await tx.ledgerPage.findUnique({ where: { id: pageId }, include: { lines: { select: { rowNo: true } } } });
      if (!page) throw new NotFoundException(NOT_FOUND);
      if (rowNo !== Math.max(0, ...page.lines.map((l) => l.rowNo)) + 1) throw new ConflictException('Trang này vừa có thêm dòng. Tải lại trang để xem.');
      const line = await tx.ledgerLine.create({ data: { pageId, rowNo, isBill: false, reasons: [] } });
      await this.settle(tx, { ...line, page, bill: null }, input, who);
      ({ id } = line);
    });
    return { id };
  }

  /** Opened by mistake: the software may read the photo after all. */
  async untype(pageId: number) {
    const { branchId } = await this.typed(pageId);
    await this.locked(branchId, async (tx) => {
      const { count } = await tx.ledgerPage.deleteMany({ where: { id: pageId, byHand: true, lines: { none: {} } } });
      if (!count) throw new ConflictException('Trang này đã có dòng, không để phần mềm đọc lại được nữa.');
    });
    return { id: pageId };
  }

  private async typed(id: number): Promise<{ branchId: number }> {
    const page = await this.prisma.ledgerPage.findFirst({ where: { id }, select: { branchId: true, byHand: true } });
    if (!page) throw new NotFoundException(NOT_FOUND);
    if (!page.byHand) throw new ConflictException('Trang này do phần mềm đọc, không gõ thêm dòng được.');
    return page;
  }

  // ---------- settle ----------

  /** The day the money belongs to. Lines already counted move with it, so that is logged on them. Then lines that waited only for the day count: `counted`. */
  async setDate(id: number, date: Date, who: Who) {
    const page = await this.prisma.ledgerPage.findFirst({ where: { id }, select: { branchId: true, byHand: true, date: true } });
    if (!page) throw new NotFoundException(NOT_FOUND);
    const same = ymd(page.date) === ymd(date);
    await this.locked(page.branchId, async (tx) => {
      const p = await tx.ledgerPage.findUniqueOrThrow({ where: { id }, include: { lines: { where: { status: { not: 'removed' } }, include: { bill: { include: { reviews: BY_SOFTWARE } } } } } });
      if (ymd(p.date) === ymd(date)) return;
      await tx.ledgerPage.update({ where: { id }, data: { date } });
      await tx.reviewLog.createMany({ data: p.lines.filter((l) => l.status === 'confirmed').map((l) => ({ lineId: l.id, userId: who.userId, action: 'fix', changes: { date: [ymd(p.date), ymd(date)] } })) });
      for (const l of p.lines) {
        // A hóa đơn that got its day from this page moves with it.
        if (l.status === 'confirmed' && l.bill && ymd(l.bill.date) === ymd(p.date) && corrected('bill', l.bill.reviews, { date: ymd(l.bill.date) }).length) {
          await tx.repairBill.update({ where: { id: l.bill.id }, data: { date } });
          await logAuto(tx, { billId: l.bill.id }, { date: ymd(p.date) }, { date: ymd(date) });
        }
        // "Khác ngày trên hóa đơn" was about the old day.
        if (l.status !== 'draft' || !l.bill) continue;
        const differs = otherDay(l.bill.date, date);
        if (differs === l.reasons.includes('bill_date')) continue;
        const reasons = differs ? [...l.reasons, 'bill_date'] : l.reasons.filter((r) => r !== 'bill_date');
        await this.warn(tx, l.id, l.bill.id, reasons.length ? reasons : ['page_date']);
      }
    });
    if (page.byHand || same) return { id, counted: 0 };
    const confirmed = () => this.prisma.ledgerLine.count({ where: { pageId: id, status: 'confirmed' } });
    const before = await confirmed();
    // The day is saved either way: the same rules run again with the next photos.
    await this.ledger.process(page.branchId, new Set()).catch((e: unknown) => this.log.error((e as Error).message));
    return { id, counted: Math.max(0, (await confirmed()) - before) };
  }

  /** Lưu và duyệt: the corrected line counts from now on. */
  async confirm(id: number, input: LineInput, who: Who) {
    await this.onLine(id, who, (tx, line) => this.settle(tx, line, input, who));
    return { id };
  }

  /** Several lines of one page, exactly as they were read. All or none. */
  async confirmMany(ids: number[], who: Who) {
    const branchId = await this.onePage(ids);
    await this.locked(branchId, async (tx) => {
      for (const l of await tx.ledgerLine.findMany({ where: { id: { in: ids } }, orderBy: { rowNo: 'asc' }, include: { page: true, bill: true } })) {
        const { plate, phone, bike, work, cash, transfer } = l;
        await this.settle(tx, l, { plate, phone, bike, work, cash, transfer, billId: l.bill?.id ?? null }, who);
      }
    });
    return { count: ids.length };
  }

  /** Not a real entry (a page sent twice, a crossed-out row). Its hóa đơn becomes free again. */
  async remove(id: number, who: Who) {
    await this.onLine(id, who, (tx, line) => this.drop(tx, line, who));
    return { id };
  }

  /** Bỏ cả trang: the lines of a page that was sent twice. All or none. */
  async removeMany(ids: number[], who: Who) {
    const branchId = await this.onePage(ids);
    await this.locked(branchId, async (tx) => {
      for (const l of await tx.ledgerLine.findMany({ where: { id: { in: ids } }, include: { bill: true } })) await this.drop(tx, l, who);
    });
    return { count: ids.length };
  }

  private async drop(tx: Tx, line: LedgerLine & { bill: RepairBill | null }, who: Who) {
    if (line.status !== 'draft') throw new ConflictException('Dòng này đã được xử lý. Tải lại trang để xem.');
    if (line.bill) await this.free(tx, line.bill.id);
    await tx.ledgerLine.update({ where: { id: line.id }, data: { status: 'removed' } });
    await tx.reviewLog.create({ data: { lineId: line.id, userId: who.userId, action: 'remove' } });
  }

  /** The branch of these lines, which must all be on one page. */
  private async onePage(ids: number[]): Promise<number> {
    const lines = await this.prisma.ledgerLine.findMany({ where: { id: { in: ids } }, select: { id: true, pageId: true, page: { select: { branchId: true } } } });
    if (lines.length !== ids.length || new Set(lines.map((l) => l.pageId)).size !== 1) throw new NotFoundException(NOT_FOUND);
    return lines[0].page.branchId;
  }

  /** Undo. A customer or a bike that only existed because of this line goes too, or a wrong phone would stay for ever. What a person entered stays. */
  async reopen(id: number, who: Who) {
    await this.onLine(id, who, async (tx, line) => {
      if (line.status === 'draft') return;
      await this.uncount(tx, line, 'draft');
      if (line.bill) await tx.repairBill.update({ where: { id: line.bill.id }, data: { status: 'draft' } });
      await tx.reviewLog.create({ data: { lineId: id, userId: who.userId, action: 'reopen' } });
    });
    return { id };
  }

  private async uncount(tx: Tx, line: LedgerLine, status: 'draft' | 'removed') {
    await tx.ledgerLine.update({ where: { id: line.id }, data: { status, confirmedAt: null, customerId: null, vehicleId: null } });
    if (line.vehicleId) await tx.vehicle.deleteMany({ where: { id: line.vehicleId, byHand: false, lines: { none: {} } } });
    if (line.customerId) await tx.customer.deleteMany({ where: { id: line.customerId, byHand: false, lines: { none: {} } } });
  }

  /** Dùng số mới: the line of the page sent before goes, in the same step, so the money is never there twice. Answers with its hóa đơn. */
  private async replace(tx: Tx, oldId: number, line: LedgerLine & { page: { branchId: number; date: Date | null } }, who: Who): Promise<number | null> {
    const old = await tx.ledgerLine.findFirst({ where: { id: oldId, status: { not: 'removed' }, pageId: { not: line.pageId }, page: { branchId: line.page.branchId, date: line.page.date } }, include: { bill: true } });
    if (!old) throw new ConflictException('Dòng cũ vừa được thay đổi. Tải lại trang để xem.');
    if (old.bill) await this.free(tx, old.bill.id);
    await this.uncount(tx, old, 'removed');
    await tx.reviewLog.create({ data: { lineId: oldId, userId: who.userId, action: 'remove', changes: { replacedBy: line.id } } });
    return old.bill?.id ?? null;
  }

  /** The warnings of a waiting line and of its hóa đơn are always the same. */
  private async warn(tx: Tx, lineId: number, billId: number, reasons: string[]) {
    await tx.ledgerLine.update({ where: { id: lineId }, data: { reasons } });
    await tx.repairBill.update({ where: { id: billId }, data: { reasons } });
  }

  /** Words, prices, day and plate the AI could not read, or read wrong. Never revenue by itself: that is the sổ thu line, and a person still has to approve it. */
  async editBill(id: number, input: BillInput, who: Who) {
    const found = await this.prisma.repairBill.findFirst({ where: { id, ...FROM_PHOTO }, select: { branchId: true } });
    if (!found) throw new NotFoundException(NOT_FOUND);
    await this.locked(found.branchId, async (tx) => {
      const bill = await tx.repairBill.findUniqueOrThrow({ where: { id }, include: { items: true, line: { include: { page: { select: { date: true } } } } } });
      if (bill.status === 'removed') throw new ConflictException('Hóa đơn này đã bị bỏ. Tải lại trang để xem.');
      const changes: Record<string, [string | number | null, string | number | null]> = {};
      let priced = false;
      for (const { no, work, amount } of input.items) {
        const item = bill.items.find((i) => i.no === no);
        if (!item) throw new ConflictException('Hóa đơn này đã thay đổi. Tải lại trang để xem.');
        if (item.work !== work) changes[`work ${no}`] = [item.work, work];
        if (item.amount !== amount) changes[`amount ${no}`] = [item.amount, amount];
        if (item.work === work && item.amount === amount) continue;
        priced ||= item.amount !== amount;
        await tx.repairBillItem.update({ where: { billId_no: { billId: id, no } }, data: { work, amount } });
        Object.assign(item, { work, amount });
      }
      if (bill.notes !== input.notes) {
        await tx.repairBill.update({ where: { id }, data: { notes: input.notes } });
        changes.notes = [bill.notes, input.notes];
      }
      const dated = input.date !== undefined && ymd(input.date) !== ymd(bill.date);
      const plated = input.plate !== undefined && input.plate !== bill.plate;
      if (dated) changes.date = [ymd(bill.date), ymd(input.date!)];
      if (plated) changes.plate = [bill.plate, input.plate!];
      if (dated || plated) {
        const data = { ...(dated && { date: input.date }), ...(plated && { plate: input.plate }) };
        await tx.repairBill.update({ where: { id }, data });
        Object.assign(bill, data);
      }
      if ((priced || dated || plated) && bill.line?.status === 'draft') {
        // The warnings about what was corrected are about the old value. The line keeps waiting, whatever the new one is.
        const { cash, transfer, plate, page, reasons: old } = bill.line;
        const about = [...(priced ? ['bill_amount', 'bill_total', 'bill_unread'] : []), ...(dated ? ['bill_date', 'bill_date_unsure'] : []), ...(plated ? ['bill_plate'] : []), 'bill_edited'];
        const reasons = old.filter((r) => !about.includes(r));
        const total = billTotal(bill);
        if (priced && total === null) reasons.push('bill_unread');
        else if (priced && total !== (cash ?? 0) + (transfer ?? 0)) reasons.push('bill_amount');
        if (priced && total !== null && bill.writtenTotal !== null && total !== bill.writtenTotal) reasons.push('bill_total');
        if (dated && otherDay(bill.date, page.date)) reasons.push('bill_date');
        if (plated && bill.plate !== plate) reasons.push('bill_plate');
        await this.warn(tx, bill.line.id, id, reasons.length ? reasons : ['bill_edited']);
      } else if (dated && bill.reasons.includes('bill_date_unsure')) {
        await tx.repairBill.update({ where: { id }, data: { reasons: bill.reasons.filter((r) => r !== 'bill_date_unsure') } });
      }
      // Its own action: the nightly job may still join a hóa đơn that was only corrected.
      if (Object.keys(changes).length) await tx.reviewLog.create({ data: { billId: id, userId: who.userId, action: BILL_EDITED, changes } });
    });
    return { id };
  }

  /** A hóa đơn photo that is not needed (sent twice, another paper). Only while no line has it. */
  async removeBill(id: number, who: Who) {
    const bill = await this.prisma.repairBill.findFirst({ where: { id }, select: { branchId: true } });
    if (!bill) throw new NotFoundException(NOT_FOUND);
    await this.locked(bill.branchId, async (tx) => {
      const { count } = await tx.repairBill.updateMany({ where: { id, lineId: null, status: 'draft' }, data: { status: 'removed' } });
      if (!count) throw new ConflictException('Hóa đơn này đã được xử lý. Tải lại trang để xem.');
      await tx.reviewLog.create({ data: { billId: id, userId: who.userId, action: 'remove' } });
    });
    return { id };
  }

  /** Removed by mistake: it waits again, without a line. Never approved here or by the nightly job; a person joins it to its line. */
  async reopenBill(id: number, who: Who) {
    const bill = await this.prisma.repairBill.findFirst({ where: { id }, select: { branchId: true } });
    if (!bill) throw new NotFoundException(NOT_FOUND);
    await this.locked(bill.branchId, async (tx) => {
      const { count } = await tx.repairBill.updateMany({ where: { id, lineId: null, status: 'removed' }, data: { status: 'draft', reasons: ['not_in_ledger'] } });
      if (!count) throw new ConflictException('Hóa đơn này đã được mở lại. Tải lại trang để xem.');
      await tx.reviewLog.create({ data: { billId: id, userId: who.userId, action: BILL_REOPENED } });
    });
    return { id };
  }

  private async settle(tx: Tx, line: LedgerLine & { page: { branchId: number; date: Date | null }; bill: RepairBill | null }, { replaces, ...input }: LineInput, who: Who) {
    const at = `Dòng ${line.rowNo}: `;
    if (line.status !== 'draft') throw new ConflictException(`${at}đã được xử lý. Tải lại trang để xem.`);
    if (!line.page.date) throw new ConflictException('Hãy chọn ngày của trang sổ trước.');
    const why = stops(input);
    if (why) throw new BadRequestException(at + why + '.');
    if (replaces) {
      const billId = await this.replace(tx, replaces, line, who);
      input.billId ??= billId;
    }

    // Logged on the hóa đơn too: the nightly job leaves a hóa đơn with a log alone, so it cannot undo this choice.
    const chose = (billId: number, from: number | null, to: number | null) => tx.reviewLog.create({ data: { billId, userId: who.userId, action: 'fix', changes: { lineId: [from, to] } } });
    if (line.bill && line.bill.id !== input.billId) {
      await this.free(tx, line.bill.id);
      await chose(line.bill.id, line.id, null);
    }
    let name: string | null = null;
    if (input.billId !== null) {
      const bill = await tx.repairBill.findFirst({ where: { id: input.billId, branchId: line.page.branchId, status: 'draft', OR: [{ lineId: null }, { lineId: line.id }] } });
      if (!bill) throw new ConflictException(`${at}hóa đơn này đã gắn với dòng khác.`);
      name = bill.customerName;
      if (bill.lineId === null) await chose(bill.id, null, line.id);
      // The person says it is this visit: what could not be read on the hóa đơn is what the line says.
      const was = { plate: bill.plate, bike: bill.bike, date: ymd(bill.date) };
      const filled = { plate: bill.plate ?? input.plate, bike: bill.bike ?? input.bike };
      const date = bill.date ?? line.page.date;
      await tx.repairBill.update({ where: { id: bill.id }, data: { lineId: line.id, status: 'confirmed', reasons: [], ...filled, date } });
      await logAuto(tx, { billId: bill.id }, was, { ...filled, date: ymd(date) });
    }
    const { billId, ...fields } = input;
    const owner = input.phone ? await keepCustomer(tx, { phone: input.phone, plate: input.plate, bike: input.bike, name }) : { customerId: null, vehicleId: null };
    await tx.ledgerLine.update({ where: { id: line.id }, data: { ...fields, ...owner, status: 'confirmed', reasons: [], confirmedAt: new Date() } });

    const { plate, phone, bike, work, cash, transfer } = line;
    const old: Record<string, string | number | null> = { plate, phone, bike, work, cash, transfer, billId: line.bill?.id ?? null };
    const now: Record<string, string | number | null> = { ...fields, billId };
    const changes = Object.fromEntries(Object.keys(now).filter((k) => old[k] !== now[k]).map((k) => [k, [old[k], now[k]]]));
    // `reasons`: what the person was warned about when approving.
    await tx.reviewLog.create({ data: { lineId: line.id, userId: who.userId, action: 'confirm', changes: { ...changes, reasons: line.reasons } } });
  }

  private free(tx: Tx, billId: number) {
    return tx.repairBill.update({ where: { id: billId }, data: { lineId: null, status: 'draft', reasons: ['not_in_ledger'] } });
  }

  private async onLine(id: number, who: Who, work: (tx: Tx, line: Prisma.LedgerLineGetPayload<{ include: { page: true; bill: true } }>) => Promise<void>) {
    const found = await this.prisma.ledgerLine.findFirst({ where: { id }, select: { page: { select: { branchId: true } } } });
    if (!found) throw new NotFoundException(NOT_FOUND);
    await this.locked(found.page.branchId, async (tx) => work(tx, await tx.ledgerLine.findUniqueOrThrow({ where: { id }, include: { page: true, bill: true } })));
  }

  /** The same lock as the nightly job, so the two never write the same lines at once. */
  private locked(branchId: number, work: (tx: Tx) => Promise<void>): Promise<void> {
    return this.prisma.$transaction(
      async (tx) => {
        await lockFor(tx, `photos.branch.${branchId}`);
        await work(tx);
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  }
}

/** Every line was on a page sent before: nothing to do here. */
export const isSame = (lines: { status: string; reasons: string[] }[]) => lines.length > 0 && lines.every((l) => l.status === 'removed' && l.reasons.includes('already'));

/** As in `check`: a day nobody knows speaks against nothing. */
const otherDay = (bill: Date | null, page: Date | null) => bill !== null && page !== null && ymd(bill) !== ymd(page);

/** The plate read on the hóa đơn, when the sổ thu went first although it says another one. */
function otherPlate(plate: string | null, bill: { plate: string | null; reviews: { changes: Prisma.JsonValue }[] }): string | null {
  if (oneOff(plate, bill.plate)) return bill.plate;
  return plate === bill.plate ? (corrected('bill', bill.reviews, { plate: bill.plate })[0]?.from ?? null) : null;
}

/** What the software filled in (`from` null) or corrected and nobody changed since: from what was read to what is there now. */
export function corrected(on: 'line' | 'bill', logs: { changes: Prisma.JsonValue }[], now: Record<string, string | null>) {
  return Object.entries(now).flatMap(([what, to]) => {
    const steps = logs.flatMap((l) => (l.changes as Record<string, [string | null, string | null]> | null)?.[what] ? [(l.changes as Record<string, [string | null, string | null]>)[what]] : []);
    const from = steps[0]?.[0] ?? null;
    return steps.length && to !== null && steps.at(-1)![1] === to && from !== to ? [{ on, what, from, to }] : [];
  });
}

/** The items added up; the written total only when no item has a price. */
const billTotal = (b: { items: { amount: number | null }[]; writtenTotal: number | null }) => (b.items.some((i) => i.amount !== null) ? b.items.reduce((t, i) => t + (i.amount ?? 0), 0) : b.writtenTotal);

export function billView(b: RepairBill & { items: { no: number; work: string | null; amount: number | null }[] }) {
  const { id, photoId, serial, plate, phone, bike, customerName, notes, status, reasons } = b;
  return { id, photoId, serial, date: ymd(b.date), plate, phone, bike, customerName, total: billTotal(b), notes, status, reasons, items: b.items.map(({ no, work, amount }) => ({ no, work, amount })) };
}
