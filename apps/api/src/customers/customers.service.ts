// Khách hàng: who they are, their bikes, and every visit with its hóa đơn. Visits come from the sổ thu; a hóa đơn never adds money.
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { isPhone } from '../photos/check.js';
import { billView } from '../photos/review.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { customerListSql, type CustomerRow } from './customers.sql.js';

const MAX_TEXT = 100;
const NOT_FOUND = 'Không tìm thấy khách hàng này.';
const isDuplicate = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

export type BikeInput = { plate: string; bike: string | null };
export type CustomerInput = { phone: string; name: string | null; vehicle: BikeInput | null };

function textOf(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string' || v.length > MAX_TEXT) throw new BadRequestException('Nội dung quá dài hoặc không đúng.');
  return v.trim() || null;
}
const compact = (v: unknown) => textOf(v)?.replace(/[\s.-]/g, '') || null;

/** The same rule as in Duyệt sổ thu: plates are the 4 or 5 last digits, as in the sổ thu. */
export function parseBike(body: unknown): BikeInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const plate = compact(b.plate);
  if (!plate || !/^\d{4,5}$/.test(plate)) throw new BadRequestException('Biển số cần 4 hoặc 5 số cuối.');
  return { plate, bike: textOf(b.bike) };
}
export function parsePlate(plate: string): string {
  if (!/^\d{4,5}$/.test(plate)) throw new BadRequestException('Biển số không đúng.');
  return plate;
}
export function parseCustomer(body: unknown): CustomerInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const phone = compact(b.phone);
  if (!phone || !isPhone(phone)) throw new BadRequestException('Số điện thoại chưa đúng (10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09).');
  const hasPlate = compact(b.plate) !== null;
  if (!hasPlate && textOf(b.bike)) throw new BadRequestException('Có loại xe thì cần thêm biển số.');
  return { phone, name: textOf(b.name), vehicle: hasPlate ? parseBike(b) : null };
}
export const parseName = (body: unknown) => textOf((body as { name?: unknown } | null | undefined)?.name);
export function parsePage(page: unknown): number {
  const n = Number(page ?? 1);
  if (!Number.isInteger(n) || n < 1 || n > 100_000) throw new BadRequestException('Số trang không đúng.');
  return n;
}

const VISITS = {
  where: { status: 'confirmed' },
  orderBy: [{ page: { date: 'desc' } }, { id: 'desc' }],
  include: { page: { select: { date: true, photoId: true, branch: { select: { code: true, name: true } } } }, bill: { include: { items: { orderBy: { no: 'asc' } } } } },
} satisfies Prisma.LedgerLineFindManyArgs;
/** A line with a phone always has its customer once it is approved. */
const NO_PHONE = { status: 'confirmed', customerId: null } satisfies Prisma.LedgerLineWhereInput;

const visitOf = (l: Prisma.LedgerLineGetPayload<typeof VISITS>) => ({
  id: l.id,
  date: l.page.date?.toISOString().slice(0, 10) ?? null,
  branch: l.page.branch,
  plate: l.plate,
  bike: l.bike,
  work: l.work,
  paid: (l.cash ?? 0) + (l.transfer ?? 0),
  photoId: l.page.photoId,
  bill: l.bill && billView(l.bill),
});
const paidOf = (visits: { paid: number }[]) => visits.reduce((t, v) => t + v.paid, 0);

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: string, page: number) {
    const rows = await this.prisma.$queryRaw<CustomerRow[]>(customerListSql(q, page));
    return { total: rows[0]?.total ?? 0, customers: rows.map(({ id, phone, name, plates, bikes, visits, paid, lastVisit }) => ({ id, phone, name, plates, bikes, visits, paid, lastVisit })) };
  }

  async one(id: number) {
    const c = await this.prisma.customer.findUnique({
      where: { id },
      include: { vehicles: { orderBy: { id: 'asc' }, select: { id: true, plate: true, bike: true } }, lines: VISITS },
    });
    if (!c) throw new NotFoundException(NOT_FOUND);
    const plates = c.vehicles.map((v) => v.plate);
    // Plates are written without the province part, and a customer can change their phone: shown as a link, never joined.
    const [others, noPhone] = plates.length
      ? await Promise.all([this.ownersOf(plates, id), this.prisma.ledgerLine.findMany({ where: { ...NO_PHONE, plate: { in: plates } }, distinct: ['plate'], select: { plate: true } })])
      : [[], []];
    const vehicles = c.vehicles.map((v) => ({
      ...v,
      alsoAt: [...others.filter((o) => o.plate === v.plate).map(({ plate: _, ...o }) => o), ...(noPhone.some((l) => l.plate === v.plate) ? [{ id: null, phone: null, name: null, bike: null }] : [])],
    }));
    const visits = c.lines.map(visitOf);
    return { id: c.id, phone: c.phone, name: c.name, vehicles, paid: paidOf(visits), visits };
  }

  /** The approved lines without a phone, by the plate on them: maybe one bike, maybe two with the same digits. */
  async byPlate(plate: string) {
    const [lines, owners] = await Promise.all([this.prisma.ledgerLine.findMany({ ...VISITS, where: { ...NO_PHONE, plate } }), this.ownersOf([plate])]);
    if (!lines.length) throw new NotFoundException('Không còn lượt nào của biển số này mà thiếu số điện thoại.');
    const visits = lines.map(visitOf);
    const bike = [...new Set(visits.flatMap((v) => v.bike ?? []))].join(', ') || null;
    return { id: null, phone: null, name: null, vehicles: [{ id: 0, plate, bike, alsoAt: owners.map(({ plate: _, ...o }) => o) }], paid: paidOf(visits), visits };
  }

  private async ownersOf(plates: string[], but?: number) {
    const found = await this.prisma.vehicle.findMany({
      where: { plate: { in: plates }, ...(but !== undefined && { customerId: { not: but } }) },
      orderBy: { id: 'desc' },
      select: { plate: true, bike: true, customer: { select: { id: true, phone: true, name: true } } },
    });
    return found.map((o) => ({ plate: o.plate, ...o.customer, bike: o.bike }));
  }

  /** One customer per phone: a phone that is already known gives that customer back, unchanged. */
  async create({ phone, name, vehicle }: CustomerInput): Promise<{ id: number; existed: boolean }> {
    const known = () => this.prisma.customer.findUnique({ where: { phone }, select: { id: true } });
    const old = await known();
    if (old) return { id: old.id, existed: true };
    try {
      const { id } = await this.prisma.customer.create({ data: { phone, name, byHand: true, ...(vehicle && { vehicles: { create: { ...vehicle, byHand: true } } }) }, select: { id: true } });
      return { id, existed: false };
    } catch (e) {
      // Someone else, or the photo reading, made the same customer a moment ago.
      const now = isDuplicate(e) ? await known() : null;
      if (now) return { id: now.id, existed: true };
      throw e;
    }
  }

  async rename(id: number, name: string | null) {
    const { count } = await this.prisma.customer.updateMany({ where: { id }, data: { name, byHand: true } });
    if (!count) throw new NotFoundException(NOT_FOUND);
    return { id };
  }

  async addBike(id: number, bike: BikeInput) {
    try {
      await this.prisma.$transaction(async (tx) => {
        // The customer is marked too: deleting a customer deletes the bikes.
        const { count } = await tx.customer.updateMany({ where: { id }, data: { byHand: true } });
        if (!count) throw new NotFoundException(NOT_FOUND);
        await tx.vehicle.create({ data: { customerId: id, ...bike, byHand: true } });
      });
    } catch (e) {
      if (isDuplicate(e)) throw new ConflictException(`Khách này đã có xe biển số ${bike.plate}.`);
      throw e;
    }
    return { id };
  }

  /** Only for a customer typed in by mistake: one with any line in the sổ thu stays. */
  async remove(id: number) {
    const { count } = await this.prisma.customer.deleteMany({ where: { id, lines: { none: {} } } });
    if (count) return { id };
    if (await this.prisma.customer.findUnique({ where: { id }, select: { id: true } })) throw new ConflictException('Khách này đã có lịch sử sửa xe nên không xoá được.');
    throw new NotFoundException(NOT_FOUND);
  }
}
