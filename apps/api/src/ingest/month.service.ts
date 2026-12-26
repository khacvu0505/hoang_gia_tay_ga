// Bảng công tháng: show how the file is read, then save it as one mark per person per day (core.day_mark).
import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { branchOn } from '../catalog/branch-on.js';
import { asDate, BEGINNING, code as checkCode, TEMP_CODE, ymd } from '../catalog/catalog.input.js';
import { LOCK as CATALOG_LOCK } from '../catalog/catalog.service.js';
import { ErrorsService } from '../errors/errors.service.js';
import { lockFor } from '../prisma/lock.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TZ } from '../summary/daily.sql.js';
import { localDate, SummaryService } from '../summary/summary.service.js';
import type { Sender } from './ingest.service.js';
import { loadLookup } from './lookup.js';
import type { MonthAnswers } from './month.answers.js';
import { type Cell, daysIn, fits, type Grid, type GridRow, markKey, readGrids } from './month-grid.js';
import { branchDayKey, dayKey, type MachineWhy, type PunchDay } from './machine.diff.js';
import { agrees, counted, type Question, settle } from './month.choices.js';
import { factText, monthChanges, sameFact } from './month.diff.js';
import { UploadFormatError } from './parse.js';

export type PreviewRow = {
  row: number;
  code: string | null;
  name: string | null;
  branch: string;
  note: string | null;
  /** What the cell says, by day: "1", "0,5", "OFF", "NV", "07:35", or the text itself. '' = empty. */
  marks: string[];
  /** The person this code belongs to. null = a person has to say. */
  staffId: number | null;
  /** Branches the staff list has for this person on these days. Another one than the row says: maybe the code is of someone else now. */
  homes: number[];
  /** First / last day in the grid that the staff list does not know yet. */
  startDate: string | null;
  endDate: string | null;
};
export type MonthPreview = {
  kind: 'month';
  sheets: string[];
  /** null: more than one month grid in the file, a person has to choose. */
  sheet: string | null;
  month: string | null;
  days: number;
  rows: PreviewRow[];
  /** Every branch or mark text in the file: how often it is a mark, and the branch it is known as. */
  texts: { text: string; cells: number; branchId: number | null }[];
};
/** A day somebody has to choose, as shown: texts as in the grid ("1", "0,5", "OFF", "07:35", a branch code). */
export type MonthQuestion = {
  staffId: number;
  name: string;
  date: string;
  why: MachineWhy | null;
  /** The punches of that day; branch = its code. */
  machine: { in: string | null; out: string | null; branch: string } | null;
  /** What is saved, when this file changes it. */
  old: string | null;
  /** The branch the saved day is at; "0,5" alone does not say it. */
  oldAt: string | null;
  /** Was the saved day chosen or typed in the app before? */
  oldChoice: 'sheet' | 'machine' | 'fixed' | null;
  /** null = the cell is empty now. */
  sheet: string | null;
  /** The branch of the row: where a typed day starts from. */
  branchId: number;
};
export type MonthResult = {
  fileId: number;
  month: string;
  people: number;
  /** How many of them are new in the staff list. */
  added: number;
  moved: number;
  leftOut: number;
  /** Working days at the own branch, half days as 0,5; the way the client's own total counts. */
  work: number;
  elsewhere: number;
  off: number;
  /** Days somebody decided differently from the sheet: by the punches, or typed / kept in the app. */
  byMachine: number;
  byHand: number;
  summary: { from: string; to: string } | { error: string };
};

type Person = { id: number; code: string; name: string; branchId: number; startDate: Date | null; endDate: Date | null; moves: { date: Date; fromBranchId: number }[] };
type Mark = { staffId: number; date: string; kind: 'full' | 'half' | 'off'; branchId: number; gridBranchId: number; lateAt: string | null };

const dayOf = (month: string, day: number) => `${month}-${String(day).padStart(2, '0')}`;
const dayBefore = (date: string) => ymd(new Date(asDate(date).getTime() - 86_400_000));
const vn = (date: string) => date.split('-').reverse().join('/');
const homeOn = (p: Person, date: string) => branchOn({ branch: p.branchId, moves: p.moves.map((m) => ({ date: m.date, fromBranch: m.fromBranchId })) }, date).now;
/** Shorter than this at another branch is helping out, not worth a question. */
const MOVE_DAYS = 14;

/** The branch someone works at from a day until the last mark of the row, days off between: maybe a move, maybe a long help. A person has to say. */
export function longStay(cells: Cell[], branchOf: (text: string) => number | null | undefined): { day: number; branchId: number } | null {
  let found: { day: number; branchId: number } | null = null;
  const last = cells.at(-1);
  if (!last || last.kind === 'left') return null;
  for (let i = cells.length - 1; i >= 0; i--) {
    const c = cells[i];
    if (i < cells.length - 1 && cells[i + 1].day !== c.day + 1) break;
    if (c.kind === 'off') continue;
    const branchId = c.kind === 'text' ? branchOf(c.text) : null;
    if (!branchId || (found && branchId !== found.branchId)) break;
    found = { day: c.day, branchId };
  }
  return found && last.day - found.day + 1 >= MOVE_DAYS ? found : null;
}

const shown = (c: Cell) => (c.kind === 'text' ? c.text : c.kind === 'full' ? (c.lateAt ?? '1') : { half: '0,5', off: 'OFF', left: 'NV' }[c.kind]);

/** First working day, when the row starts empty; last one, when it ends in "NV". Only what the staff list does not say yet. */
export function workDays(cells: Cell[], month: string, p: Pick<Person, 'startDate' | 'endDate' | 'moves'>): { startDate: string | null; endDate: string | null } {
  const there = cells.filter((c) => c.kind !== 'left');
  if (!there.length) return { startDate: null, endDate: null };
  const first = dayOf(month, there[0].day);
  const gone = cells.find((c) => c.kind === 'left' && c.day > there.at(-1)!.day);
  const last = gone ? dayBefore(dayOf(month, gone.day)) : null;
  const [was, until] = [p.startDate && ymd(p.startDate), p.endDate && ymd(p.endDate)];
  return {
    startDate: there[0].day > 1 && (was === null || was < first) && (until === null || until >= first) ? first : null,
    // A move after that day would be left hanging: that is for Chi nhánh, nhân sự.
    endDate: last && (until === null || until > last) && !p.moves.some((m) => ymd(m.date) > last) ? last : null,
  };
}

function question(q: Question, name: string, codeOf: (branchId: number) => string): MonthQuestion {
  const branchId = (q.sheet ?? q.old)!.gridBranchId;
  return {
    staffId: q.staffId, name, date: q.date, why: q.why, branchId,
    machine: q.punches && { in: q.punches.in, out: q.punches.out, branch: codeOf(q.punches.branchId) },
    old: q.old && factText(q.old, branchId, codeOf),
    oldAt: q.old && codeOf(q.old.branchId),
    oldChoice: q.old?.choice ?? null,
    sheet: q.sheet && factText(q.sheet, branchId, codeOf),
  };
}

@Injectable()
export class MonthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: SummaryService,
    private readonly errors: ErrorsService,
  ) {}

  /** null = not a month grid. Saves nothing. */
  async preview(bytes: Buffer, sheet?: string, month?: string): Promise<MonthPreview | null> {
    const grids = await this.read(bytes);
    if (!grids.length) return null;
    const sheets = grids.map((g) => g.sheet);
    const grid = this.pick(grids, sheet);
    if (!grid) return { kind: 'month', sheets, sheet: null, month: null, days: 0, rows: [], texts: [] };
    const m = this.monthOf(grid, month);
    const { staffOf, people, branchIdOf } = await this.known();
    const count = new Map<string, { text: string; cells: number }>();
    const seen = (text: string, n: number) => {
      const k = markKey(text);
      const t = count.get(k) ?? { text, cells: 0 };
      t.cells += n;
      count.set(k, t);
    };
    for (const r of grid.rows) {
      seen(r.branch, 0);
      for (const c of r.cells) if (c.kind === 'text') seen(c.text, 1);
    }
    return {
      kind: 'month',
      sheets,
      sheet: grid.sheet,
      month: m,
      days: m ? daysIn(m) : grid.days,
      rows: grid.rows.map((r) => {
        const p = people.get(staffOf(r.code) ?? 0);
        const marks = Array<string>(grid.days).fill('');
        for (const c of r.cells) marks[c.day - 1] = shown(c);
        const homes = p && m ? [...new Set(r.cells.map((c) => homeOn(p, dayOf(m, c.day))))] : [];
        return {
          row: r.row, code: r.code, name: r.name, branch: r.branch, note: r.note, marks,
          staffId: p?.id ?? null,
          homes,
          ...(m ? workDays(r.cells, m, p ?? { startDate: null, endDate: null, moves: [] }) : { startDate: null, endDate: null }),
        };
      }),
      texts: [...count.values()].map((t) => ({ ...t, branchId: branchIdOf(t.text) })),
    };
  }

  /**
   * Saves the marks of one month, in one transaction, then rebuilds the summary. Everything must be answered: a row or a mark
   * nobody explained is a 400, never a guess. The month of the same branches is replaced as a whole: 409 with what would change
   * until `replace` is sent. A day the punches say differently needs a choice: 409 with those days until each has one, also for a new month.
   * Someone who helped here is also in the grid of their own branch: those other days are not touched.
   */
  async save(filename: string, bytes: Buffer, a: MonthAnswers, by: Sender): Promise<MonthResult> {
    const grids = await this.read(bytes);
    const grid = grids.length ? this.pick(grids, a.sheet) : undefined;
    if (!grid) throw new BadRequestException(grids.length ? 'File có nhiều bảng công. Hãy chọn một bảng.' : 'File này không phải bảng công tháng.');
    const month = this.monthOf(grid, a.month);
    if (!month) throw new BadRequestException('Chưa rõ bảng công của tháng nào.');
    const known = await this.known();

    const given = new Map([...a.branches].map(([k, v]) => [markKey(k), v]));
    for (const id of given.values()) if (id !== null && !known.branchCode.has(id)) throw new BadRequestException('Không tìm thấy chi nhánh này.');
    const branchOf = (text: string): number | null | undefined => known.branchIdOf(text) ?? given.get(markKey(text));

    const taken: { r: GridRow; p: Person }[] = [];
    const leftOut = new Set<number>();
    for (const r of grid.rows) {
      const added = a.newPeople.get(r.row);
      if (added) {
        const branchId = branchOf(r.branch);
        if (!branchId) throw new BadRequestException(`Dòng ${r.row}: chưa rõ là chi nhánh nào.`);
        taken.push({ r, p: { id: -r.row, code: added.code ?? '', name: added.name, branchId, startDate: null, endDate: null, moves: [] } }); // the real id comes when it is saved
        continue;
      }
      const id = a.people.has(r.row) ? a.people.get(r.row)! : known.staffOf(r.code);
      if (id === null && a.people.has(r.row)) {
        leftOut.add(r.row);
        continue;
      }
      const p = known.people.get(id ?? 0);
      if (!p) throw new BadRequestException(`Dòng ${r.row}: chưa rõ là nhân viên nào.`);
      taken.push({ r, p });
    }
    if (!taken.length) throw new BadRequestException('Không còn dòng nào để lưu.');

    const today = localDate(new Date());
    const marks = new Map<string, Mark>();
    for (const { r, p } of taken) {
      const own = branchOf(r.branch);
      if (!own) throw new BadRequestException(`Dòng ${r.row}: chưa rõ là chi nhánh nào.`);
      for (const c of r.cells) {
        if (c.kind === 'left') continue;
        const date = dayOf(month, c.day);
        if (date > today) continue; // not here yet: the grid was filled in ahead
        let branchId = own;
        if (c.kind === 'text') {
          const other = branchOf(c.text);
          if (other === undefined) throw new BadRequestException(`Chưa rõ "${c.text}" là gì.`);
          if (other === null) continue; // not a branch: left out on purpose
          branchId = other;
        }
        const key = `${p.id}|${date}`;
        const mark: Mark = { staffId: p.id, date, kind: c.kind === 'text' ? 'full' : c.kind, branchId, gridBranchId: own, lateAt: c.kind === 'full' ? (c.lateAt ?? null) : null };
        const twice = marks.get(key);
        // Helped at a branch of the same file: both grids say so. The row of the own branch is kept.
        if (twice && (twice.gridBranchId === own || !sameFact(twice, mark))) throw new BadRequestException(`${p.code} – ${p.name} có hai dòng cùng ghi ngày ${vn(date)}. Hãy chọn lại người hoặc không nhập một dòng.`);
        if (!twice || own === homeOn(p, date)) marks.set(key, mark);
      }
    }
    const list = [...marks.values()];
    if (!list.length) throw new BadRequestException('Không có ngày công nào để lưu.');
    // Someone who had a temporary code, and the file now has the real one.
    const real = new Map(taken.flatMap(({ r, p }) => (p.id > 0 && TEMP_CODE.test(p.code) && r.code !== null && known.staffOf(r.code) === null ? [[p.id, checkCode(r.code.replace(/\s/g, ''))] as const] : [])));
    const whose = new Map(taken.map(({ r, p }) => [r.row, real.get(p.id) ?? (p.code ? p.code : p.name)]));
    const [from, to] = [dayOf(month, 1), dayOf(month, daysIn(month))];
    const gridBranches = [...new Set(list.map((m) => m.gridBranchId))];
    const staffIds = [...new Set(taken.map((t) => t.p.id))];
    const inMonth = { gte: asDate(from), lte: asDate(to) };

    for (const c of a.choices.values()) if (typeof c === 'object' && !known.branchCode.has(c.branchId)) throw new BadRequestException('Không tìm thấy chi nhánh này.');

    const codeOf = (id: number) => known.branchCode.get(id) ?? '';
    const { fileId, datesFrom, codes, added, moved, final } = await this.prisma.$transaction(
      async (tx) => {
        await lockFor(tx, CATALOG_LOCK);
        await lockFor(tx, 'core.day_mark');
        const here = await tx.dayMark.findMany({ where: { date: inMonth, OR: [{ gridBranchId: { in: gridBranches } }, { staffId: { in: staffIds } }] }, select: { staffId: true, date: true, kind: true, branchId: true, gridBranchId: true, lateAt: true, choice: true, fileKind: true, fileBranchId: true, fileLateAt: true, fileId: true } });
        // Days that were only typed in the app, of people who are not in this file, are not for this file to delete.
        const saved = here.filter((o) => o.fileId !== null || staffIds.includes(o.staffId)).map((o) => ({ ...o, date: ymd(o.date) }));
        const markOf = (o: { staffId: number; date: string }) => marks.get(dayKey(o.staffId, o.date));
        const elsewhere = saved.filter((o) => !gridBranches.includes(o.gridBranchId) && markOf(o)); // days this person has in the grid of another branch
        const agreed = new Map(elsewhere.filter((o) => agrees(o, markOf(o)!)).map((o) => [dayKey(o.staffId, o.date), o]));
        const against = elsewhere.filter((o) => !agrees(o, markOf(o)!));
        const old = [...saved.filter((o) => gridBranches.includes(o.gridBranchId)), ...against];
        const news = list.filter((m) => !agreed.has(dayKey(m.staffId, m.date)));
        const { punches, sent } = await this.punches(tx, from, to, staffIds);
        const s = settle({ old, sheet: news, punches, sent, today, inFile: new Set(staffIds), choices: a.choices });
        if (s.open || (old.length && !a.replace)) {
          const names = new Map([...known.people.values(), ...taken.map((t) => t.p)].map((p) => [p.id, p.code ? `${p.code} – ${p.name}` : p.name]));
          throw new ConflictException({
            message: old.length ? 'Tháng này đã có bảng công.' : 'Có ngày khác với máy chấm công.',
            reason: 'month_differs',
            /** The month is there already: a yes is needed too. */
            exists: old.length > 0,
            changes: old.length ? monthChanges(s.before, s.after, (id) => names.get(id) ?? '', codeOf) : [],
            questions: s.ask.map((q) => question(q, names.get(q.staffId) ?? '', codeOf)).sort((x, y) => staffIds.indexOf(x.staffId) - staffIds.indexOf(y.staffId) || x.date.localeCompare(y.date)),
          });
        }
        const file = await tx.uploadFile.create({
          data: {
            filename, kind: 'month_grid', method: 'file', uploadedBy: by.userId, rowCount: grid.rows.length,
            // The same file may be saved again with other answers, so the time is part of its mark.
            sha256: createHash('sha256').update(`month:${Date.now()}:`).update(bytes).digest('hex'),
          },
          select: { id: true },
        });
        await tx.attendanceRow.createMany({ data: grid.rows.map((r, i) => ({ fileId: file.id, rowNo: i + 1, payload: rawRow(r, whose.get(r.row)) })) });

        // Branch names are remembered for the next month. Staff codes are not: the client gives them out again.
        const texts = new Map(grid.rows.flatMap((r) => [r.branch, ...r.cells.flatMap((c) => (c.kind === 'text' ? [c.text] : []))]).map((t) => [markKey(t), t]));
        const names = [...given].flatMap(([k, branchId]) => (branchId !== null && k !== '' && k.length <= 30 && texts.has(k) && known.branchIdOf(k) === null ? [{ kind: 'branch' as const, code: texts.get(k)!.trim(), branchId }] : []));
        if (names.length) await tx.codeAlias.createMany({ data: names, skipDuplicates: true });

        const added = taken.filter((t) => t.p.id < 0);
        const ids = new Map<number, number>();
        const codes: string[] = [];
        if (added.length || real.size) {
          const used = new Set([...known.codes, ...(await tx.staff.findMany({ select: { code: true } })).map((s) => markKey(s.code))]);
          let n = Math.max(0, ...[...used].filter((c) => TEMP_CODE.test(c)).map((c) => Number(c.slice(3))));
          for (const [id, code] of real) {
            if (used.has(markKey(code))) throw new ConflictException(`Mã ${code} đã có người dùng. Hãy chọn lại người cho dòng có mã này.`);
            used.add(markKey(code));
            await tx.staff.update({ where: { id }, data: { code } });
            codes.push(code);
          }
          for (const { r, p } of added) {
            const code = p.code || `TAM${String(++n).padStart(3, '0')}`;
            if (used.has(markKey(code))) throw new ConflictException(`Dòng ${r.row}: mã ${code} đã có người dùng. Nhập mã khác, hoặc để trống để hệ thống cấp mã tạm.`);
            used.add(markKey(code));
            const there = r.cells.filter((c) => c.kind !== 'left');
            const { endDate } = workDays(r.cells, month, p);
            const s = await tx.staff.create({ data: { code, name: p.name, branchId: p.branchId, startDate: asDate(dayOf(month, there[0].day)), endDate: endDate ? asDate(endDate) : null }, select: { id: true } });
            ids.set(p.id, s.id);
            codes.push(code);
          }
        }
        const idOf = (id: number) => ids.get(id) ?? id;

        const starts: string[] = added.length ? [from] : [];
        let moved = 0;
        for (const { r, p } of taken) {
          const stay = a.moves.has(r.row) ? longStay(r.cells, branchOf) : null;
          const day = stay && dayOf(month, stay.day);
          if (stay && day && homeOn(p, day) !== stay.branchId && !p.moves.some((m) => ymd(m.date) >= day)) {
            await tx.staffMove.create({ data: { staffId: idOf(p.id), fromBranchId: p.branchId, date: asDate(day) } });
            await tx.staff.update({ where: { id: idOf(p.id) }, data: { branchId: stay.branchId } });
            starts.push(day);
            moved++;
          }
          if (p.id < 0) continue;
          const d = workDays(r.cells, month, p);
          const startDate = a.starts.has(r.row) ? d.startDate : null;
          const endDate = a.ends.has(r.row) ? d.endDate : null;
          if (!startDate && !endDate) continue;
          await tx.staff.update({ where: { id: p.id }, data: { ...(startDate && { startDate: asDate(startDate) }), ...(endDate && { endDate: asDate(endDate) }) } });
          starts.push(startDate ? (p.startDate ? ymd(p.startDate) : BEGINNING) : from);
        }
        await tx.dayMark.deleteMany({ where: { OR: [{ date: inMonth, gridBranchId: { in: gridBranches }, OR: [{ fileId: { not: null } }, { staffId: { in: staffIds } }] }, ...against.map((o) => ({ staffId: o.staffId, date: asDate(o.date) }))] } });
        await tx.dayMark.createMany({ data: s.rows.map((m) => ({ ...m, kind: m.kind as Mark['kind'], fileKind: m.fileKind as Mark['kind'] | null, staffId: idOf(m.staffId), date: asDate(m.date), fileId: file.id })) });
        const punchOf = new Map(punches.map((p) => [dayKey(p.staffId, p.date), p]));
        const days = [...s.rows, ...agreed.values()];
        const final = {
          counted: days.flatMap((r) => { const c = counted(r, punchOf.get(dayKey(r.staffId, r.date))); return c ? [{ ...c, gridBranchId: r.gridBranchId }] : []; }),
          byMachine: s.rows.filter((r) => r.choice === 'machine').length,
          byHand: s.rows.filter((r) => r.choice === 'fixed').length,
        };
        return { fileId: file.id, datesFrom: starts.sort()[0], codes, added: added.length, moved, final };
      },
      { timeout: 60_000 },
    );

    let summary: MonthResult['summary'];
    try {
      for (const c of codes) await this.errors.retry('staff', c); // punches that waited for this code
      await this.summary.rebuild(from, to);
      if (datesFrom) await this.summary.rebuildData(datesFrom); // a first or last working day also counts outside this month
      summary = { from: list.reduce((x, m) => (m.date < x ? m.date : x), to), to: list.reduce((x, m) => (m.date > x ? m.date : x), from) };
    } catch (e) {
      summary = { error: (e as Error).message };
    }
    const own = final.counted.filter((m) => m.kind !== 'off' && m.branchId === m.gridBranchId);
    return {
      fileId, month, people: staffIds.length, added, moved, leftOut: leftOut.size,
      work: own.reduce((n, m) => n + (m.kind === 'half' ? 0.5 : 1), 0),
      elsewhere: final.counted.filter((m) => m.kind !== 'off' && m.branchId !== m.gridBranchId).length,
      off: final.counted.filter((m) => m.kind === 'off').length,
      byMachine: final.byMachine,
      byHand: final.byHand,
      summary,
    };
  }

  /** The punches of these people by day, and which branches have any punch on which day. */
  private async punches(tx: Prisma.TransactionClient, from: string, to: string, staffIds: number[]): Promise<{ punches: PunchDay[]; sent: Set<string> }> {
    const within = Prisma.sql`punch_at >= (${from}::date::timestamp AT TIME ZONE ${TZ}) AND punch_at < ((${to}::date + 1)::timestamp AT TIME ZONE ${TZ})`;
    const day = Prisma.sql`to_char(punch_at AT TIME ZONE ${TZ}, 'YYYY-MM-DD')`;
    const punches = await tx.$queryRaw<PunchDay[]>`
      SELECT staff_id AS "staffId", date, (array_agg(branch_id ORDER BY punch_at))[1] AS "branchId",
             to_char(min(punch_at) FILTER (WHERE type = 'in') AT TIME ZONE ${TZ}, 'HH24:MI') AS "in",
             to_char(max(punch_at) FILTER (WHERE type = 'out') AT TIME ZONE ${TZ}, 'HH24:MI') AS "out"
      FROM (SELECT staff_id, branch_id, punch_at, type::text AS type, ${day} AS date FROM core.punch WHERE staff_id = ANY(${staffIds}::int[]) AND ${within}) p
      GROUP BY staff_id, date`;
    const sent = await tx.$queryRaw<{ branchId: number; date: string }[]>`SELECT DISTINCT branch_id AS "branchId", ${day} AS date FROM core.punch WHERE ${within}`;
    return { punches, sent: new Set(sent.map((x) => branchDayKey(x.branchId, x.date))) };
  }

  private async read(bytes: Buffer): Promise<Grid[]> {
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return []; // only .xlsx
    try {
      return await readGrids(bytes);
    } catch (e) {
      if (e instanceof UploadFormatError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  private pick(grids: Grid[], sheet?: string): Grid | undefined {
    if (sheet === undefined) return grids.length === 1 ? grids[0] : undefined;
    const g = grids.find((x) => x.sheet === sheet);
    if (!g) throw new BadRequestException('Không tìm thấy trang tính này trong file.');
    return g;
  }

  /** The month in the title wins; one given by a person is only used without it, and must fit the sheet. */
  private monthOf(g: Grid, given?: string): string | null {
    if (g.month || !given) return g.month;
    if (!fits(given, g.days, g.weekdays, g.rows)) throw new BadRequestException(`Bảng này không khớp với tháng ${given.slice(5)}/${given.slice(0, 4)}: sai thứ trong tuần hoặc số ngày.`);
    return given;
  }

  private async known() {
    const [lookup, staff, branches] = await Promise.all([
      loadLookup(this.prisma),
      this.prisma.staff.findMany({ select: { id: true, code: true, name: true, branchId: true, startDate: true, endDate: true, moves: { select: { date: true, fromBranchId: true } } } }),
      this.prisma.branch.findMany({ select: { id: true, code: true } }),
    ]);
    const codes = new Map([...lookup.staff].map(([k, v]) => [markKey(k), v.id]));
    const names = new Map([...lookup.branches].map(([k, id]) => [markKey(k), id]));
    return {
      people: new Map<number, Person>(staff.map((s) => [s.id, s])),
      codes: new Set(codes.keys()),
      branchCode: new Map(branches.map((b) => [b.id, b.code])),
      staffOf: (code: string | null) => (code === null ? null : (codes.get(markKey(code)) ?? null)),
      branchIdOf: (text: string) => names.get(markKey(text)) ?? null,
    };
  }
}

/** The row as it was, for "Dữ liệu gốc". Keys are short on purpose: Postgres sorts jsonb keys by length first. */
function rawRow(r: GridRow, code: string | undefined): Record<string, string> {
  return { CN: r.branch, Mã: r.code ?? '', 'Nhân viên': code ?? 'Không nhập', ...Object.fromEntries(r.cells.map((c) => [`d${String(c.day).padStart(2, '0')}`, shown(c)])) };
}
