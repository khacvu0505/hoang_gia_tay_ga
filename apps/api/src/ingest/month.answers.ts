// What the Kế toán answered on the review of a bảng công tháng, sent together with the file. No database here.
import { BadRequestException } from '@nestjs/common';
import { code, name } from '../catalog/catalog.input.js';
import type { Choice } from './month.choices.js';

export type MonthAnswers = {
  sheet?: string;
  /** YYYY-MM, when the file does not say it. */
  month?: string;
  /** Text in the file → branch id; null = not a branch, leave those cells out. */
  branches: Map<string, number | null>;
  /** Excel row → staff id; null = leave the row out. */
  people: Map<number, number | null>;
  /** Excel row → someone who is not in the staff list yet. code null = give a temporary one. */
  newPeople: Map<number, { name: string; code: string | null }>;
  /** Excel rows of people who now belong to the branch they work at until the end. Helping out for some days is not a move: only with a yes. */
  moves: Set<number>;
  /** Excel rows whose first / last working day should be written down. */
  starts: Set<number>;
  ends: Set<number>;
  /** Yes, take the place of what is already saved for this month. */
  replace: boolean;
  /** "staff id|YYYY-MM-DD" → what to do with a day the punches or the saved month say differently. A new person: minus the Excel row. */
  choices: Map<string, Choice>;
};

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY_RE = /^-?[1-9]\d*\|\d{4}-\d{2}-\d{2}$/;
const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const bad = () => new BadRequestException('answers are not valid.');

export function parseMonth(v: unknown): string | undefined {
  if (v === undefined || v === '') return undefined;
  if (typeof v !== 'string' || !MONTH_RE.test(v)) throw new BadRequestException('month must be YYYY-MM.');
  return v;
}

export function parseAnswers(text: string | undefined): MonthAnswers {
  let raw: unknown = {};
  try {
    raw = text ? JSON.parse(text) : {};
  } catch {
    throw bad();
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw bad();
  const b = raw as Record<string, unknown>;
  const pairs = (v: unknown): [string, number | null][] => {
    if (v === undefined) return [];
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw bad();
    return Object.entries(v).map(([k, x]) => {
      if (x !== null && !isId(x)) throw bad();
      return [k, x];
    });
  };
  const rows = (v: unknown): Set<number> => {
    if (v === undefined) return new Set();
    if (!Array.isArray(v) || !v.every(isId)) throw bad();
    return new Set(v);
  };
  const people = (v: unknown): MonthAnswers['newPeople'] => {
    if (v === undefined) return new Map();
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw bad();
    return new Map(Object.entries(v).map(([k, x]: [string, unknown]) => {
      if (typeof x !== 'object' || x === null) throw bad();
      const p = x as Record<string, unknown>;
      return [Number(k), { name: name(p.name), code: p.code ? code(p.code) : null }];
    }));
  };
  const choices = (v: unknown): MonthAnswers['choices'] => {
    if (v === undefined) return new Map();
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw bad();
    return new Map(Object.entries(v).map(([k, x]: [string, unknown]): [string, Choice] => {
      if (!DAY_RE.test(k)) throw bad();
      if (x === 'sheet' || x === 'machine' || x === 'old') return [k, x];
      if (typeof x !== 'object' || x === null) throw bad();
      const { kind, branchId } = x as Record<string, unknown>;
      if ((kind !== 'full' && kind !== 'half' && kind !== 'off') || !isId(branchId)) throw bad();
      return [k, { kind, branchId }];
    }));
  };
  if (b.sheet !== undefined && typeof b.sheet !== 'string') throw bad();
  return {
    sheet: b.sheet || undefined,
    month: parseMonth(b.month),
    branches: new Map(pairs(b.branches)),
    people: new Map(pairs(b.people).map(([k, x]) => [Number(k), x])),
    newPeople: people(b.newPeople),
    moves: rows(b.moves),
    starts: rows(b.starts),
    ends: rows(b.ends),
    replace: b.replace === true,
    choices: choices(b.choices),
  };
}
