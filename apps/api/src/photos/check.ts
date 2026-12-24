// Confirm or Draft? Plain rules on what was read from one branch's photos; the AI model never decides this.
// Rules: plans/2026-12-22-ledger-photos-to-customers.md. No database and no network here.

// ---------- what the model returns (amounts in thousand đồng, as on the paper) ----------

export type PageReading = {
  date: string | null; // YYYY-MM-DD
  lines: { row: number | null; plate: string | null; bike: string | null; service: string | null; is_bill: boolean; phone: string | null; cash: number | null; transfer: number | null; unclear: string[] }[];
  written_cash_total: number | null;
  written_transfer_total: number | null;
  written_income_total: number | null;
  written_expense_total: number | null;
};
export type BillReading = {
  serial: string | null;
  date: string | null;
  plate: string | null;
  bike: string | null;
  phone: string | null;
  customer_name: string | null;
  items: { work: string | null; amount: number | null }[];
  written_total: number | null;
  notes: string | null;
  unclear: string[];
};

// ---------- the answer (amounts in đồng) ----------

export type Reason =
  | 'page_total' // the page does not add up: no amount on it can be trusted
  | 'page_date' // no date, or not a day this photo can be about
  | 'page_twice' // the same lines as a page of another day
  | 'already' // this line is on a page sent before: left out
  | 'changed' // on a page sent before, with another amount
  | 'new_line' // the page was sent before, without this line
  | 'no_plate'
  | 'no_phone'
  | 'bad_phone'
  | 'no_amount'
  | 'unclear' // the model says it is not sure of the plate, phone or amount
  | 'no_bill' // the page says "Bill" but there is no such hóa đơn
  | 'two_bills'
  | 'bill_plate'
  | 'bill_phone'
  | 'bill_amount'
  | 'bill_date'
  | 'bill_total' // the hóa đơn itself does not add up
  | 'readings_differ' // no hóa đơn to compare with, and two readings do not agree
  | 'bill_edited' // a person corrected the price on the hóa đơn: a person approves the line too
  | 'other_phone' // a known plate with almost the same phone as before: probably one digit was misread
  | 'not_in_ledger'; // a hóa đơn that is not in the sổ thu

/** `typed`: entered by a person, so its lines count already. `saved`: its page in the database and the lines that are on it now, corrected and without the removed ones. */
export type Page = { photoId: number; uploadedAt: Date; first: PageReading; second: PageReading | null; typed?: boolean; saved?: { id: number; now: PageReading } };
export type Bill = { photoId: number; reading: BillReading };
export type CheckedLine = {
  pagePhotoId: number;
  rowNo: number;
  plate: string | null;
  phone: string | null;
  bike: string | null;
  work: string | null;
  isBill: boolean;
  cash: number | null;
  transfer: number | null;
  billPhotoId: number | null;
  reasons: Reason[]; // none = Confirm
};
export type CheckedBill = { photoId: number; plate: string | null; phone: string | null; total: number | null; reasons: Reason[] };

/** Photos may come this many days after the day they are about. */
const LATE_DAYS = 7;
/** 500 million đồng. More for one entry is a misreading, or a shop that writes full đồng instead of thousands. */
const MAX_THOUSANDS = 500_000;
const DAY = 86_400_000;

const digits = (s: string | null) => (s ?? '').replace(/\D/g, '') || null;
const text = (s: string | null) => s?.trim() || null;
export const isPhone = (p: string | null) => p !== null && /^0[35789]\d{8}$/.test(p);
/**
 * Two phones that differ in one or two digits. The same plate with a completely different phone is normal and not asked about: plates are
 * written without the province part, so two bikes can share one, and a bike can get a new owner.
 */
export const almostSame = (a: string, b: string) => a !== b && a.length === b.length && Array.from(a).filter((d, i) => d !== b[i]).length <= 2;
/** Plates are written without the province part: 4 or 5 digits. */
const plateOf = (s: string | null) => {
  const d = digits(s);
  return d && /^\d{4,5}$/.test(d) ? d : null;
};
/** Thousands on paper to đồng; null when it cannot be an amount. */
export const dong = (n: number | null) => (n !== null && Number.isInteger(n) && n >= 0 && n <= MAX_THOUSANDS ? n * 1000 : null);
const sum = (list: (number | null)[]) => list.reduce<number>((t, n) => t + (n ?? 0), 0);

function readLine(l: PageReading['lines'][number], i: number) {
  const [cash, transfer] = [dong(l.cash), dong(l.transfer)];
  return {
    rowNo: l.row ?? i + 1,
    plate: plateOf(l.plate),
    phone: digits(l.phone),
    bike: text(l.bike),
    work: text(l.service),
    isBill: l.is_bill,
    cash,
    transfer,
    amount: sum([cash, transfer]),
    // An amount that was written but cannot be one is lost by dong(): the line must not pass on the other column alone.
    odd: (l.cash !== null && cash === null) || (l.transfer !== null && transfer === null),
    unclear: l.unclear.some((u) => /plate|phone|cash|transfer/i.test(u)),
  };
}
type Line = ReturnType<typeof readLine>;

/** Lines with anything on them, each with its own row number (it is the key in the database). */
function linesOf(p: PageReading): Line[] {
  const used = new Set<number>();
  return p.lines
    .map(readLine)
    .filter((l) => l.plate || l.phone || l.work || l.isBill || l.amount || l.odd)
    .map((l) => {
      while (used.has(l.rowNo)) l.rowNo++;
      used.add(l.rowNo);
      return l;
    });
}

/** Sum of TM and CK as written, and together the written income. A total left empty is fine only when there is nothing in that column. */
function addsUp(p: PageReading, lines: Line[]): boolean {
  const cash = sum(lines.map((l) => l.cash));
  const transfer = sum(lines.map((l) => l.transfer));
  return !lines.some((l) => l.odd) && (dong(p.written_cash_total) ?? 0) === cash && (dong(p.written_transfer_total) ?? 0) === transfer && dong(p.written_income_total) === cash + transfer;
}

/** The Vietnam day of the upload, or up to a week before it. */
function dateFits(date: string | null, uploadedAt: Date): boolean {
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN;
  const uploaded = Math.floor((uploadedAt.getTime() + 7 * 3_600_000) / DAY) * DAY;
  return day <= uploaded && uploaded - day <= LATE_DAYS * DAY;
}

const sameEntry = (a: Line, b: Line) => a.amount > 0 && a.amount === b.amount && ((a.plate !== null && a.plate === b.plate) || (a.phone !== null && a.phone === b.phone));

/** The same page photographed again is another file, so the content tells. A photo from noon has only a part of the evening's: half of the shorter one is enough. */
function isRepeat(p: PageReading, lines: Line[], earlier: { first: PageReading; entries: Line[] }): boolean {
  const same = lines.filter((l) => earlier.entries.some((e) => sameEntry(l, e))).length;
  const half = same > 0 && same * 2 >= Math.min(lines.length, earlier.entries.length);
  // Under another day it takes more: a customer may come back and pay the same.
  if (p.date !== earlier.first.date) return half && same >= 3;
  return half || (earlier.entries.length > 0 && p.written_income_total !== null && p.written_income_total === earlier.first.written_income_total);
}

/**
 * Which page sent before is this one like? For the person who has to choose: the same test as above, on what is there now.
 * The most lines in common wins, then the same day, then the newest. null = none any more, its lines may have been removed.
 */
export function pageBefore<T extends { first: PageReading; now: PageReading }>(page: PageReading, earlier: T[]): T | null {
  const lines = linesOf(page);
  const like = earlier
    .map((e, at) => ({ e, at, entries: linesOf(e.now) }))
    .filter(({ e, entries }) => isRepeat(page, lines, { first: e.first, entries }))
    .map((x) => ({ ...x, same: lines.filter((l) => x.entries.some((n) => sameEntry(l, n))).length, day: Number(x.e.first.date === page.date) }));
  return like.sort((a, b) => b.same - a.same || b.day - a.day || b.at - a.at)[0]?.e ?? null;
}

/** Line by line against what is there already, one for one: the same, the same customer with another amount, or new. */
function compare(lines: Line[], there: Line[]): Map<Line, 'already' | 'changed' | 'new_line'> {
  const left = [...there];
  const take = (match: (e: Line) => boolean) => {
    const at = left.findIndex(match);
    return at >= 0 && left.splice(at, 1).length > 0;
  };
  const out = new Map<Line, 'already' | 'changed' | 'new_line'>();
  for (const l of lines) if (take((e) => sameEntry(l, e))) out.set(l, 'already');
  for (const l of lines) if (!out.has(l)) out.set(l, take((e) => (l.plate !== null && l.plate === e.plate) || (l.phone !== null && l.phone === e.phone)) ? 'changed' : 'new_line');
  return out;
}

/**
 * All pages and hóa đơn of ONE branch that are still open, in any order.
 * `phonesOf`: phones already known for a plate, from confirmed customers.
 */
export function check(pages: Page[], bills: Bill[], phonesOf: ReadonlyMap<string, readonly string[]> = new Map()): { lines: CheckedLine[]; bills: CheckedBill[] } {
  const book: { photoId: number; first: PageReading; lines: Line[]; entries: Line[]; second: Map<number, Line>; why: Reason[]; twice: boolean; against: ReturnType<typeof compare> }[] = [];
  // What is in the books already comes first, in the order it got there; then the oldest photo.
  const rank = (p: Page) => (p.typed ? 0 : p.saved ? 1 : 2);
  for (const p of [...pages].sort((a, b) => rank(a) - rank(b) || (a.saved?.id ?? 0) - (b.saved?.id ?? 0) || a.uploadedAt.getTime() - b.uploadedAt.getTime() || a.photoId - b.photoId)) {
    const lines = linesOf(p.first);
    const repeats = book.filter((b) => isRepeat(p.first, lines, b));
    const sameDay = repeats.filter((b) => b.first.date === p.first.date);
    /** The same page under another day: one of the two days is wrong, only a person can say which. */
    const twice = repeats.length > 0 && !sameDay.length;
    const against: ReturnType<typeof compare> = sameDay.length ? compare(lines, sameDay.flatMap((b) => b.entries)) : new Map();
    const why: Reason[] = [];
    // A typed page has no written totals, and a person chose its day.
    if (!p.typed && !addsUp(p.first, lines)) why.push('page_total');
    if (!p.typed && !dateFits(p.first.date, p.uploadedAt)) why.push('page_date');
    if (twice) why.push('page_twice');
    const entries = p.saved ? linesOf(p.saved.now) : twice ? [] : lines.filter((l) => against.get(l) !== 'already');
    book.push({ photoId: p.photoId, first: p.first, lines, entries, second: new Map(p.second ? linesOf(p.second).map((l) => [l.rowNo, l]) : []), why, twice, against });
  }

  const papers = bills.map(({ photoId, reading: r }) => {
    const amounts = r.items.map((i) => dong(i.amount));
    const written = dong(r.written_total);
    const items = amounts.some((a) => a !== null) ? sum(amounts) : null;
    const reasons: Reason[] = [];
    if ((items !== null && written !== null && items !== written) || r.items.some((x, i) => x.amount !== null && amounts[i] === null)) reasons.push('bill_total');
    if (r.unclear.some((u) => /plate|phone|amount|total/i.test(u))) reasons.push('unclear');
    return { photoId, date: r.date, plate: plateOf(r.plate), phone: digits(r.phone), total: items ?? written, reasons, line: null as Line | null };
  });
  type Paper = (typeof papers)[number];

  // Two of plate / phone / amount equal = the same visit. The best fit is joined first; the date only breaks a tie.
  const billOf = new Map<Line, Paper>();
  const doubled = new Set<Line>();
  const pairs = book
    .filter((p) => !p.twice)
    .flatMap((p) => p.lines.filter((l) => p.against.get(l) !== 'already').flatMap((line) => papers.map((paper) => ({ line, paper, same: likeness(line, paper), day: paper.date === p.first.date ? 1 : 0 }))))
    .filter((x) => x.same >= 2)
    .sort((a, b) => b.same - a.same || b.day - a.day);
  for (const { line, paper } of pairs) {
    if (paper.line || billOf.has(line)) continue;
    billOf.set(line, paper);
    paper.line = line;
  }
  // A hóa đơn left over although it fits a line that already has one: perhaps the same paper photographed twice.
  for (const { line, paper } of pairs) {
    if (paper.line) continue;
    doubled.add(line);
    paper.reasons.push('two_bills');
    paper.line = line;
  }

  const lines = book.flatMap((p) =>
    p.lines.map((l): CheckedLine => {
      const paper = billOf.get(l);
      const seen = p.against.get(l);
      if (seen === 'already') {
        const { rowNo, plate, phone, bike, work, isBill, cash, transfer } = l;
        return { pagePhotoId: p.photoId, rowNo, plate, phone, bike, work, isBill, cash, transfer, billPhotoId: null, reasons: ['already'] };
      }
      const reasons: Reason[] = seen ? [seen, ...p.why] : [...p.why];
      if (!l.plate) reasons.push('no_plate');
      if (!l.phone) reasons.push('no_phone');
      else if (!isPhone(l.phone)) reasons.push('bad_phone');
      if (!l.amount || l.odd) reasons.push('no_amount');
      if (l.unclear) reasons.push('unclear');
      if (paper) {
        if (paper.plate !== l.plate) reasons.push('bill_plate');
        if (paper.phone !== l.phone) reasons.push('bill_phone');
        if (paper.total !== l.amount) reasons.push('bill_amount');
        // An unreadable date does not speak against the other three; another day does.
        if (paper.date !== null && paper.date !== p.first.date) reasons.push('bill_date');
        reasons.push(...paper.reasons.filter((r) => !reasons.includes(r)));
        if (doubled.has(l)) reasons.push('two_bills');
      } else {
        const again = p.second.get(l.rowNo);
        if (l.isBill || again?.isBill) reasons.push('no_bill');
        else if (!again || again.plate !== l.plate || again.phone !== l.phone || again.cash !== l.cash || again.transfer !== l.transfer) reasons.push('readings_differ');
      }
      const known = (l.plate && phonesOf.get(l.plate)) || [];
      if (l.phone && !known.includes(l.phone) && known.some((k) => almostSame(k, l.phone!))) reasons.push('other_phone');
      const { rowNo, plate, phone, bike, work, isBill, cash, transfer } = l;
      return { pagePhotoId: p.photoId, rowNo, plate, phone, bike, work, isBill, cash, transfer, billPhotoId: paper?.photoId ?? null, reasons };
    }),
  );
  const lineOf = new Map(lines.filter((l) => l.billPhotoId !== null).map((l) => [l.billPhotoId, l]));
  return {
    lines,
    // A hóa đơn follows its line: both papers are confirmed together or not at all.
    bills: papers.map(({ photoId, plate, phone, total, reasons, line }) => ({
      photoId,
      plate,
      phone,
      total,
      reasons: line === null ? [...reasons, 'not_in_ledger'] : (lineOf.get(photoId)?.reasons ?? reasons),
    })),
  };
}

function likeness(l: Line, b: { plate: string | null; phone: string | null; total: number | null }): number {
  return Number(l.plate !== null && l.plate === b.plate) + Number(l.phone !== null && l.phone === b.phone) + Number(l.amount > 0 && l.amount === b.total);
}
