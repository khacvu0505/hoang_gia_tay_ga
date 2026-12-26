// Checks for everything typed on "Chi nhánh, nhân sự". Messages are shown on the page as they are, so they are Vietnamese.
import { BadRequestException } from '@nestjs/common';
import type { CodeKind } from '../errors/errors.service.js';

export type BranchInput = { code: string; name: string };
/** Dates: YYYY-MM-DD; null = no limit. */
export type StaffCreate = { code: string; name: string; branchId: number; startDate: string | null; endDate: string | null };
/** moveDate only matters when branchId changes: first day at the new branch; null = the old branch was a mistake, fix every day. */
export type StaffUpdate = Omit<StaffCreate, 'code'> & { moveDate: string | null; /** Only for a person who has a temporary code. */ code?: string };
export type AliasInput = { kind: CodeKind; code: string; targetId: number };

/** Given by the app to someone the bảng công has no code for. The only codes that can be changed. */
export const TEMP_CODE = /^TAM\d+$/;
const MAX_CODE = 30;
const MAX_NAME = 120;
/** Before any real day: "from the beginning" for a rebuild. */
export const BEGINNING = '0001-01-01';

export const asDate = (s: string) => new Date(`${s}T00:00:00Z`);
export const ymd = (d: Date) => d.toISOString().slice(0, 10);

function obj(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new BadRequestException('Send a JSON object.');
  return body as Record<string, unknown>;
}

export function code(v: unknown): string {
  const s = typeof v === 'string' ? v.trim().normalize('NFC') : '';
  if (!s) throw new BadRequestException('Chưa nhập mã.');
  if (s.length > MAX_CODE || /\s/.test(s)) throw new BadRequestException(`Mã không có dấu cách và dài tối đa ${MAX_CODE} ký tự.`);
  return s;
}

export function name(v: unknown): string {
  const s = typeof v === 'string' ? v.trim().normalize('NFC') : '';
  if (!s) throw new BadRequestException('Chưa nhập tên.');
  if (s.length > MAX_NAME) throw new BadRequestException(`Tên dài tối đa ${MAX_NAME} ký tự.`);
  return s;
}

function id(v: unknown, what: string): number {
  if (!Number.isInteger(v) || (v as number) < 1) throw new BadRequestException(`Chưa chọn ${what}.`);
  return v as number;
}

function date(v: unknown, what: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(asDate(v).getTime()) || ymd(asDate(v)) !== v) {
    throw new BadRequestException(`${what} không hợp lệ.`);
  }
  return v;
}

function workDays(b: Record<string, unknown>) {
  const startDate = date(b.startDate, 'Ngày bắt đầu làm');
  const endDate = date(b.endDate, 'Ngày làm cuối');
  if (startDate && endDate && startDate > endDate) throw new BadRequestException('Ngày làm cuối phải từ ngày bắt đầu làm trở đi.');
  return { startDate, endDate };
}

export function parseBranchCreate(body: unknown): BranchInput {
  const b = obj(body);
  return { code: code(b.code), name: name(b.name) };
}

export const parseBranchName = (body: unknown): string => name(obj(body).name);

export function parseStaffCreate(body: unknown): StaffCreate {
  const b = obj(body);
  return { code: code(b.code), name: name(b.name), branchId: id(b.branchId, 'chi nhánh'), ...workDays(b) };
}

export function parseStaffUpdate(body: unknown): StaffUpdate {
  const b = obj(body);
  return { name: name(b.name), branchId: id(b.branchId, 'chi nhánh'), moveDate: date(b.moveDate, 'Ngày chuyển'), ...workDays(b), ...(b.code !== undefined && { code: code(b.code) }) };
}

export function parseAlias(body: unknown): AliasInput {
  const b = obj(body);
  if (b.kind !== 'staff' && b.kind !== 'branch') throw new BadRequestException('kind must be "staff" or "branch".');
  return { kind: b.kind, code: code(b.code), targetId: id(b.targetId, b.kind === 'staff' ? 'nhân viên' : 'chi nhánh') };
}

type Before = { branchId: number; startDate: string | null; endDate: string | null };

/** First day whose attendance can change with this edit; null when only the name changed. */
export function changedFrom(old: Before, next: StaffUpdate): string | null {
  const days: string[] = [];
  if (old.startDate !== next.startDate) days.push(old.startDate ?? BEGINNING, next.startDate ?? BEGINNING);
  if (old.endDate !== next.endDate) days.push(...[old.endDate, next.endDate].filter((d) => d !== null));
  if (old.branchId !== next.branchId) days.push(next.moveDate ?? BEGINNING);
  return days.length ? days.sort()[0] : null;
}
