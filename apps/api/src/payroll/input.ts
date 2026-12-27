// Checks what is sent to /payroll. Amounts in đồng, days in steps of at most two decimals.
import { BadRequestException } from '@nestjs/common';
import { type Part, PARTS, type Rule, type Typed } from './calc.js';

/** What is kept for one person and month. */
export type Line = Typed & { title: string; note: string };

const MAX_MONEY = 1_000_000_000;
const MAX_TEXT = 200;
const MAX_LINES = 1000;

function obj(v: unknown): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new BadRequestException('Send a JSON object.');
  return v as Record<string, unknown>;
}
function num(v: unknown, label: string, min: number, max: number, decimals = 0): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max || Math.abs(v * 10 ** decimals - Math.round(v * 10 ** decimals)) > 1e-6) {
    throw new BadRequestException(`${label}: số không hợp lệ.`);
  }
  return v;
}
const orNull = <T>(v: unknown, read: (v: unknown) => T): T | null => (v === null || v === undefined ? null : read(v));
const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX_TEXT) : '');

export const LABELS: Record<Part | 'paidLeave' | 'overtime' | 'bonus' | 'insurance' | 'advance' | 'transfer' | 'off' | 'late' | 'work' | 'stdDays', string> = {
  base: 'Lương cơ bản', duty: 'Trách nhiệm', diligence: 'Chuyên cần', allowance: 'Phụ cấp', dinner: 'Cơm tối', lunch: 'Cơm trưa', stay: 'Ngoại trú / Bồi dưỡng', manager: 'Bồi dưỡng quản lý',
  paidLeave: 'Nghỉ phép có lương', overtime: 'Làm thêm (ngày)', bonus: 'Thưởng / điều chỉnh', insurance: 'BHXH', advance: 'Tạm ứng', transfer: 'Lương chuyển khoản',
  off: 'Nghỉ không lương', late: 'Số lần đi trễ', work: 'Công nhập tay', stdDays: 'Công chuẩn',
};

/** From, to, decimals: what may be saved. The reader of the client's file uses the same, so a strange cell is named before anybody presses Lưu. */
export const LIMITS: Record<keyof typeof LABELS, [min: number, max: number, decimals: number]> = {
  ...(Object.fromEntries([...PARTS, 'insurance', 'advance', 'transfer'].map((k) => [k, [0, MAX_MONEY, 0]])) as Record<Part | 'insurance' | 'advance' | 'transfer', [number, number, number]>),
  bonus: [-MAX_MONEY, MAX_MONEY, 0], paidLeave: [0, 31, 2], overtime: [0, 31, 2], off: [0, 31, 2], work: [0, 31, 2], late: [0, 99, 0], stdDays: [1, 31, 0],
};

/** YYYY-MM. */
export function parseMonth(v: unknown): string {
  if (typeof v !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(v)) throw new BadRequestException('month must be YYYY-MM.');
  return v;
}

export function parseLine(v: unknown): Line {
  const b = obj(v);
  const read = (k: keyof typeof LABELS) => num(b[k], LABELS[k], ...LIMITS[k]);
  const own = (k: keyof typeof LABELS) => orNull(b[k], () => read(k));
  return {
    title: text(b.title),
    note: text(b.note),
    ...(Object.fromEntries(PARTS.map((p) => [p, read(p)])) as Record<Part, number>),
    stdDays: own('stdDays'),
    noExtra: b.noExtra === true,
    paidLeave: read('paidLeave'),
    overtime: read('overtime'),
    bonus: read('bonus'),
    insurance: read('insurance'),
    advance: read('advance'),
    transfer: read('transfer'),
    off: own('off'),
    late: own('late'),
    work: own('work'),
  };
}

/** Body { lines: [{ staffId, ...Line }] }: one person from the panel, or everybody of a file. */
export function parseLines(body: unknown): (Line & { staffId: number })[] {
  const { lines } = obj(body);
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > MAX_LINES) throw new BadRequestException('lines must be a list.');
  const out = lines.map((l) => ({ staffId: num(obj(l).staffId, 'staffId', 1, 2_147_483_647), ...parseLine(l) }));
  if (new Set(out.map((l) => l.staffId)).size !== out.length) throw new BadRequestException('Một người có hai dòng lương.');
  return out;
}

/** Body { stdDays, freeOff, factor, lateFine: number | null }. */
export function parseRule(body: unknown): Rule {
  const b = obj(body);
  return {
    stdDays: num(b.stdDays, 'Công chuẩn', 1, 31),
    freeOff: num(b.freeOff, 'Số ngày nghỉ', 0, 31, 2),
    factor: num(b.factor, 'Hệ số', 1, 5, 2),
    lateFine: orNull(b.lateFine, (x) => num(x, 'Phạt đi trễ', 0, MAX_MONEY)),
  };
}
