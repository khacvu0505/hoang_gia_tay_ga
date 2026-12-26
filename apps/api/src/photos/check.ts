// Confirm or Draft? Plain rules on what was read from one branch's photos; the AI model never decides this.
// Rules: plans/2026-12-22-ledger-photos-to-customers.md, plans/2026-12-24-auto-approve-matching-lines.md, plans/2026-12-24-match-and-correct-misreadings.md. No database and no network here.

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
  | 'no_total' // no Tổng thu on the page and no hóa đơn: nothing proves the amount
  | 'page_date' // no date, not a day this photo can be about, or an older day that only one reading says
  | 'page_twice' // the same lines as a page of another day
  | 'already' // this line is on a page sent before: left out
  | 'changed' // on a page sent before, with another amount
  | 'new_line' // the page was sent before, without this line
  | 'no_plate'
  | 'no_phone'
  | 'no_amount'
  | 'big_amount' // more than a visit costs: perhaps full đồng taken for thousands
  | 'unclear' // the model says it is not sure of the plate, phone or amount
  | 'no_bill' // the page says "Bill" but there is no such hóa đơn
  | 'two_bills'
  | 'bill_plate'
  | 'bill_phone'
  | 'bill_amount'
  | 'bill_date'
  | 'bill_date_unsure' // the day read on the hóa đơn cannot be right: left empty for a person
  | 'bill_total' // the hóa đơn itself does not add up
  | 'bill_unread' // an amount on the hóa đơn cannot be read, or there is none at all
  | 'readings_differ' // no hóa đơn to compare with, and two readings do not agree
  | 'bill_edited' // a person corrected the hóa đơn: a person approves the line too
  | 'other_phone' // a known plate with almost the same phone as before: probably one digit was misread
  | 'not_in_ledger'; // a hóa đơn that is not in the sổ thu

/** `dated`: its day was chosen, not read. `typed`: entered by a person, so its lines count already. `saved`: its page in the database and the lines that are on it now, corrected and without the removed ones. */
export type Page = { photoId: number; uploadedAt: Date; first: PageReading; second: PageReading | null; dated?: boolean; typed?: boolean; saved?: { id: number; now: PageReading } };
/** `plates`: what other readings of the same hóa đơn say; they only help to find its line. `typedDate`: a person chose its day. */
export type Bill = { photoId: number; reading: BillReading; uploadedAt?: Date; unsureDate?: boolean; typedDate?: boolean; plates?: (string | null)[] };
/** What says which bike and whose it is. */
export type Who = { plate: string | null; phone: string | null; bike: string | null };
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
  read: Who; // as it was on the page, before the hóa đơn helped
  reasons: Reason[]; // none = Confirm
};
/** `fixed`: what it says after the sổ thu helped; null = leave it as it was read. `look`: joined only to show a difference in money. */
export type CheckedBill = { photoId: number; plate: string | null; phone: string | null; total: number | null; fixed: (Who & { date: string | null }) | null; look: boolean; reasons: Reason[] };

/** Photos may come this many days after the day they are about. */
const LATE_DAYS = 7;
/** A sổ thu page can be sent later than that when both readings say the same day (user, 26/12). */
const MAX_AGE_DAYS = 180;
/** 500 million đồng: more for one entry cannot be. So a bigger number is not in thousands: the shop wrote full đồng ("1.700.000"). */
const MAX_THOUSANDS = 500_000;
/** In đồng. From here a person looks first: "180.000" written in full becomes 180 million. The level is a guess (user agreed, 24/12). */
const BIG = 50_000_000;
const DAY = 86_400_000;

const digits = (s: string | null) => (s ?? '').replace(/\D/g, '') || null;
const text = (s: string | null) => s?.trim() || null;
export const isPhone = (p: string | null) => p !== null && /^0[35789]\d{8}$/.test(p);
/** A number nobody can be called on counts as no number (user, 24/12): no warning, no customer. It still helps to find the other paper. */
const phoneOf = (p: string | null) => (isPhone(p) ? p : null);
/**
 * Two phones that differ in one or two digits. The same plate with a completely different phone is normal and not asked about: plates are
 * written without the province part, so two bikes can share one, and a bike can get a new owner.
 */
export const almostSame = (a: string, b: string) => a !== b && a.length === b.length && Array.from(a).filter((d, i) => d !== b[i]).length <= 2;
/** One character misread. */
export const oneOff = (a: string | null, b: string | null) => a !== null && b !== null && a.length === b.length && Array.from(a).filter((d, i) => d !== b[i]).length === 1;
/** "Honda 150" and "Honda150" are one bike. */
const model = (s: string | null) => s?.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') || null;
/** Plates are written without the province part: 4 or 5 digits. */
const plateOf = (s: string | null) => {
  const d = digits(s);
  return d && /^\d{4,5}$/.test(d) ? d : null;
};
/**
 * What is on paper to đồng; null when it cannot be an amount. Only the unit is worked out, the amount itself is never corrected (user, 24/12).
 * Full đồng of 500.000 or less looks like thousands and cannot be told apart here.
 */
export function dong(n: number | null): number | null {
  if (n === null || !Number.isInteger(n) || n < 0) return null;
  if (n <= MAX_THOUSANDS) return n * 1000;
  return n % 1000 === 0 && n <= MAX_THOUSANDS * 1000 ? n : null;
}
const sum = (list: (number | null)[]) => list.reduce<number>((t, n) => t + (n ?? 0), 0);

/**
 * Works added under the first sum of a hóa đơn ("3359, Nhớt Máy + 180, Nhớt Láp + 90, 3629") are read as notes: they stand beside "Ghi chú".
 * They become items like the others, but only when that makes the items add up to the written total exactly (user, 26/12). Else nothing changes.
 */
export function withAdded(r: BillReading): BillReading {
  const written = dong(r.written_total);
  if (!r.notes || written === null) return r;
  const added: BillReading['items'] = [];
  const notes = r.notes
    .replace(/([^+\n;,]*[^+\n;,\s])\s*\+\s*(\d+(?:\.\d{3})*)[ \t]*(?=[\n;,]|$)/g, (_, work: string, n: string) => (added.push({ work: work.trim(), amount: Number(n.replaceAll('.', '')) }), ''))
    .split('\n')
    .map((x) => x.replace(/^[\s;,]+|[\s;,]+$/g, ''))
    .filter(Boolean)
    .join('\n');
  const items = [...r.items, ...added];
  if (!added.length || items.some((i) => i.amount !== null && dong(i.amount) === null) || sum(items.map((i) => dong(i.amount))) !== written) return r;
  return { ...r, items, notes: notes || null };
}

/** What the model was not sure of. */
const unclearOf = (list: string[]) => ({ plate: list.some((u) => /plate/i.test(u)), phone: list.some((u) => /phone/i.test(u)), money: list.some((u) => /cash|transfer|amount|total/i.test(u)) });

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
    unclear: unclearOf(l.unclear),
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

/** Every total that is written is what its lines add up to. One left empty says nothing: some branches write only Tổng thu (CN06, 23/12). */
function addsUp(p: PageReading, lines: Line[]): boolean {
  const cash = sum(lines.map((l) => l.cash));
  const transfer = sum(lines.map((l) => l.transfer));
  const same = (written: number | null, there: number) => written === null || dong(written) === there;
  return !lines.some((l) => l.odd) && same(p.written_cash_total, cash) && same(p.written_transfer_total, transfer) && same(p.written_income_total, cash + transfer);
}

/** Many branches write no total at all. That is not a wrong total. */
const hasTotal = (p: PageReading) => [p.written_cash_total, p.written_transfer_total, p.written_income_total].some((n) => n !== null);

/** The Vietnam day of the upload, or up to a week before it. */
function dateFits(date: string | null, uploadedAt: Date): boolean {
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN;
  const uploaded = Math.floor((uploadedAt.getTime() + 7 * 3_600_000) / DAY) * DAY;
  return day <= uploaded && uploaded - day <= LATE_DAYS * DAY;
}

/** Both readings of the page say the same day. */
const readTwice = (p: Page) => p.first.date !== null && p.first.date === p.second?.date;
/** Sent late, but a day it can be about: real, not to come, and less than half a year ago (a guess), because a misread year is about a year away. */
function isPast(date: string | null, uploadedAt: Date): boolean {
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!day || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) return false;
  const age = uploadedAt.getTime() + 7 * 3_600_000 - day.getTime();
  return age >= 0 && age < MAX_AGE_DAYS * DAY;
}

/** A day was read on the hóa đơn, but the photo cannot be about it (2016, or a day still to come): probably misread. No day at all is not doubtful. */
export const doubtful = (date: string | null, uploadedAt: Date): boolean => date !== null && !dateFits(date, uploadedAt);

/**
 * The day of a hóa đơn from its readings: the first one that can be right. Else a day and a month that are right in the year of the upload:
 * the year is often scribbled ("2026" looks like "2025"), and `wrong` is then the day that was read. None = empty, never a guess.
 */
export function billDate(read: (string | null)[], uploadedAt: Date): { date: string | null; unsure: boolean; wrong: string | null } {
  if (!doubtful(read[0] ?? null, uploadedAt)) return { date: read[0] ?? null, unsure: false, wrong: null };
  const date = read.find((d) => dateFits(d, uploadedAt));
  if (date) return { date, unsure: false, wrong: null };
  const year = new Date(uploadedAt.getTime() + 7 * 3_600_000).getUTCFullYear();
  for (const d of read)
    for (const y of [year, year - 1]) {
      const fixed = d && d.replace(/^\d{4}/, String(y));
      if (fixed && dateFits(fixed, uploadedAt)) return { date: fixed, unsure: false, wrong: d };
    }
  return { date: null, unsure: true, wrong: null };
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
 * `phonesOf`: phones already known for a plate, from confirmed customers. `bikeOf`: the bike of such a customer, by "plate phone".
 */
export function check(pages: Page[], bills: Bill[], phonesOf: ReadonlyMap<string, readonly string[]> = new Map(), bikeOf: ReadonlyMap<string, string> = new Map()): { pages: { photoId: number; date: string | null }[]; lines: CheckedLine[]; bills: CheckedBill[] } {
  const book: { page: Page; photoId: number; first: PageReading; lines: Line[]; entries: Line[]; second: Map<number, Line>; why: Reason[]; twice: boolean; against: ReturnType<typeof compare> }[] = [];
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
    if (!p.typed && hasTotal(p.first) && !addsUp(p.first, lines)) why.push('page_total');
    if (twice) why.push('page_twice');
    const entries = p.saved ? linesOf(p.saved.now) : twice ? [] : lines.filter((l) => against.get(l) !== 'already');
    book.push({ page: p, photoId: p.photoId, first: p.first, lines, entries, second: new Map(p.second ? linesOf(p.second).map((l) => [l.rowNo, l]) : []), why, twice, against });
  }

  const papers = bills.map(({ photoId, reading: r, uploadedAt, unsureDate, typedDate = false, plates = [] }) => {
    const amounts = r.items.map((i) => dong(i.amount));
    const written = dong(r.written_total);
    const items = amounts.some((a) => a !== null) ? sum(amounts) : null;
    const reasons: Reason[] = [];
    // Two different things to look for on the paper: a number that is missing here, or numbers that do not add up.
    const lost = r.items.some((x, i) => x.amount !== null && amounts[i] === null) || (r.written_total !== null && written === null);
    if (lost || (items ?? written) === null) reasons.push('bill_unread');
    else if (items !== null && written !== null && items !== written) reasons.push('bill_total');
    if (unsureDate) reasons.push('bill_date_unsure');
    return { photoId, date: r.date, typedDate, plate: plateOf(r.plate), plates: [r.plate, ...plates].map(plateOf), phone: digits(r.phone), bike: text(r.bike), total: items ?? written, uploadedAt, unclear: unclearOf(r.unclear), reasons, line: null as Line | null, look: false };
  });
  type Paper = (typeof papers)[number];
  /** The hóa đơn as this line would have it: of its readings, the plate that is the same or one digit off. */
  const asFor = (l: Line, b: Paper): Paper => ({ ...b, plate: b.plates.find((p) => p !== null && p === l.plate) ?? b.plates.find((p) => oneOff(p, l.plate)) ?? b.plate });
  const join = (line: Line, paper: Paper) => {
    billOf.set(line, paper);
    paper.plate = asFor(line, paper).plate;
    paper.line = line;
  };

  // Two of plate / phone / amount equal = the same visit. The best fit is joined first; the date only breaks a tie.
  const billOf = new Map<Line, Paper>();
  const doubled = new Set<Line>();
  const pairs = book
    .filter((p) => !p.twice)
    .flatMap((p) => p.lines.filter((l) => p.against.get(l) !== 'already').flatMap((line) => papers.map((paper) => ({ line, paper, same: likeness(line, asFor(line, paper)), day: paper.date === p.first.date ? 1 : 0 }))))
    .filter((x) => x.same >= 2)
    .sort((a, b) => b.same - a.same || b.day - a.day);
  for (const { line, paper } of pairs) {
    if (paper.line || billOf.has(line)) continue;
    join(line, paper);
  }
  // A hóa đơn left over although it fits a line that already has one: perhaps the same paper photographed twice.
  for (const { line, paper } of pairs) {
    if (paper.line) continue;
    doubled.add(line);
    paper.reasons.push('two_bills');
    paper.line = line;
  }

  // Then what the AI misread: one weaker sign more, but only when one hóa đơn fits one line. First with the same money, then those that only show a difference.
  for (const strength of ['sure', 'look'] as const) {
    const left = book
      .filter((p) => !p.twice)
      .flatMap((p) => p.lines.filter((l) => p.against.get(l) !== 'already' && !billOf.has(l)).flatMap((line) => papers.filter((x) => !x.line && together(x, p.page)).map((paper) => ({ line, paper, fit: weakFit(line, asFor(line, paper)) }))))
      .filter((x) => x.fit === 'sure' || x.fit === strength);
    for (const { line, paper, fit } of left) {
      if (fit !== strength || left.some((x) => (x.line === line) !== (x.paper === paper))) continue;
      join(line, paper);
      paper.look = strength === 'look';
    }
  }

  const callable = <T extends { phone: string | null }>(x: T): T => ({ ...x, phone: phoneOf(x.phone) });
  const mergeOf = (l: Line, paper: Paper, p: (typeof book)[number]) => {
    const again = p.page.typed ? l : p.second.get(l.rowNo);
    return merge(callable(l), callable(paper), again && callable(again), phonesOf, bikeOf);
  };
  const merged = new Map(book.flatMap((p) => p.lines.flatMap((l) => (billOf.has(l) ? [[l, mergeOf(l, billOf.get(l)!, p)] as const] : []))));
  // A page without a day takes the one of its hóa đơn: two that match must say the same, and none another. Never when that makes it look like a page sent before.
  const dayOfPage = new Map(book.map((p) => [p, p.first.date]));
  for (const p of book) {
    if (p.first.date !== null || p.page.typed) continue;
    const joined = p.lines.flatMap((l) => (billOf.has(l) ? [{ l, paper: billOf.get(l)! }] : [])).filter((x) => x.paper.date !== null);
    const [day, ...others] = new Set(joined.map((x) => x.paper.date));
    if (!day || others.length || joined.filter((x) => merged.get(x.l)!.sure).length < 2 || !dateFits(day, p.page.uploadedAt)) continue;
    const sentBefore = book.some((q) => q !== p && dayOfPage.get(q) === day && isRepeat({ ...p.first, date: day }, p.lines, { first: { ...q.first, date: day }, entries: q.entries }));
    if (!sentBefore) dayOfPage.set(p, day);
  }
  for (const p of book) if (!p.page.typed && !p.page.dated && !dateFits(dayOfPage.get(p)!, p.page.uploadedAt) && !(readTwice(p.page) && isPast(p.first.date, p.page.uploadedAt))) p.why.splice(p.why.includes('page_total') ? 1 : 0, 0, 'page_date');

  /**
   * The same visit by plate and money: the day of the sổ thu goes first and the hóa đơn takes it (user, 25/12 and 26/12), also when its hóa đơn agree on another day.
   * Only when the two readings of the page do not say the same day, those hóa đơn are believed enough to ask a person.
   */
  const takesDay = (p: (typeof book)[number], l: Line, paper: Paper): boolean => {
    const day = dayOfPage.get(p)!;
    if (day === null || paper.date === null || paper.date === day || paper.typedDate || p.why.includes('page_date') || !merged.get(l)!.sure) return false;
    const says = (d: string) => p.lines.filter((x) => billOf.get(x)?.date === d).length;
    return p.page.typed || p.page.dated || readTwice(p.page) || says(paper.date) <= says(day) + 1;
  };

  const lines = book.flatMap((p) =>
    p.lines.map((l): CheckedLine => {
      const paper = billOf.get(l);
      const date = dayOfPage.get(p)!;
      const m = merged.get(l);
      const read = { plate: l.plate, phone: l.phone, bike: l.bike };
      const { plate, phone, bike } = m?.line ?? callable(read);
      const seen = p.against.get(l);
      if (seen === 'already') {
        const { rowNo, work, isBill, cash, transfer } = l;
        return { pagePhotoId: p.photoId, rowNo, ...read, work, isBill, cash, transfer, billPhotoId: null, read, reasons: ['already'] };
      }
      const reasons: Reason[] = seen ? [seen, ...p.why] : [...p.why];
      if (!plate) reasons.push('no_plate');
      if (!phone) reasons.push('no_phone');
      if (!l.amount || l.odd) reasons.push('no_amount');
      if (l.amount >= BIG) reasons.push('big_amount');
      // Not sure of a plate or phone does not matter where the other paper filled it in, or says the same.
      if (l.unclear.money || (l.unclear.plate && !(m?.sure && (l.plate === null || paper?.plate === l.plate))) || (l.unclear.phone && !(m?.sure && l.phone === null && phone !== null))) reasons.push('unclear');
      if (paper && m) {
        if (!reasons.includes('unclear') && (paper.unclear.money || (paper.unclear.phone && paper.phone !== null) || (paper.unclear.plate && l.plate === null))) reasons.push('unclear');
        reasons.push(...m.differ);
        // No amount at all is `bill_unread`, not another amount.
        if (paper.total !== null && paper.total !== l.amount) reasons.push('bill_amount');
        // An unreadable date, on either paper, does not speak against the other three; another day does.
        if (paper.date !== null && date !== null && paper.date !== date && !takesDay(p, l, paper)) reasons.push('bill_date');
        // A day that cannot be read does not matter once plate and money say it is this visit.
        const dayKnown = date !== null && m.sure;
        reasons.push(...paper.reasons.filter((r) => !reasons.includes(r) && !(r === 'bill_date_unsure' && dayKnown)));
        if (doubled.has(l)) reasons.push('two_bills');
      } else {
        const again = p.second.get(l.rowNo);
        // Only the income covers all the money of the page.
        if (!p.page.typed && !p.why.includes('page_total') && p.first.written_income_total === null) reasons.push('no_total');
        if (l.isBill || again?.isBill) reasons.push('no_bill');
        else if (!again || again.plate !== l.plate || phoneOf(again.phone) !== phone || again.cash !== l.cash || again.transfer !== l.transfer) reasons.push('readings_differ');
      }
      const known = (plate && phonesOf.get(plate)) || [];
      if (phone && !known.includes(phone) && known.some((k) => almostSame(k, phone))) reasons.push('other_phone');
      const { rowNo, work, isBill, cash, transfer } = l;
      // No phone is only good to know: the money counts, no customer is made.
      return { pagePhotoId: p.photoId, rowNo, plate, phone, bike, work, isBill, cash, transfer, billPhotoId: paper?.photoId ?? null, read, reasons: reasons.every((r) => r === 'no_phone') ? [] : reasons };
    }),
  );
  const lineOf = new Map(lines.filter((l) => l.billPhotoId !== null).map((l) => [l.billPhotoId, l]));
  const dayFor = (line: Line, paper: Paper) => {
    const p = book.find((x) => x.lines.includes(line))!;
    return paper.date === null || takesDay(p, line, paper) ? dayOfPage.get(p)! : paper.date;
  };
  return {
    pages: book.map((p) => ({ photoId: p.photoId, date: dayOfPage.get(p)! })),
    lines,
    // A hóa đơn follows its line: both papers are confirmed together or not at all.
    bills: papers.map(({ photoId, plate, phone, total, unclear, look, reasons, line }) => ({
      photoId,
      plate,
      phone,
      total,
      fixed: (line && billOf.get(line)?.photoId === photoId && merged.get(line)?.sure && { ...merged.get(line)!.bill, date: dayFor(line, billOf.get(line)!) }) || null,
      look,
      reasons: line === null ? [...(Object.values(unclear).some(Boolean) ? (['unclear'] as const) : []), ...reasons, 'not_in_ledger'] : (lineOf.get(photoId)?.reasons ?? reasons),
    })),
  };
}

type Side = { plate: string | null; phone: string | null; bike: string | null; total: number | null };

/** The same day; or when one of the two days is not known, photos sent within a day of each other. */
function together(b: { date: string | null; uploadedAt?: Date }, p: Page): boolean {
  if (b.date !== null && p.first.date !== null) return b.date === p.first.date;
  return !b.uploadedAt || Math.abs(b.uploadedAt.getTime() - p.uploadedAt.getTime()) <= DAY;
}

/** Fewer than two signs are equal. `sure`: the same money, and what differs can be one misread character. `look`: the same bike or person, other money. */
function weakFit(l: Line, b: Side): 'sure' | 'look' | null {
  const other = (x: string | null, y: string | null) => x !== null && y !== null && x !== y && !oneOff(x, y);
  if (other(l.plate, b.plate) || other(l.phone, b.phone)) return null;
  const same = (x: string | null, y: string | null) => x !== null && x === y;
  const sameBike = same(model(l.bike), model(b.bike));
  if (l.amount > 0 && l.amount === b.total) return same(l.plate, b.plate) || same(l.phone, b.phone) || oneOff(l.plate, b.plate) || oneOff(l.phone, b.phone) || ((l.plate === null || b.plate === null) && sameBike) ? 'sure' : null;
  if (same(l.plate, b.plate) || same(l.phone, b.phone)) return 'look';
  return sameBike && Boolean(b.total) && (b.total === l.cash || b.total === l.transfer) ? 'look' : null;
}

/**
 * Both papers of one visit put together: what is empty comes from the other one, one misread character is corrected. Never the money.
 * Phones that cannot be one are left out before. `again`: the second reading of the line. `sure`: the same money and one plate, so both papers may be corrected.
 */
function merge(l: Line, b: Side, again: Line | undefined, phonesOf: ReadonlyMap<string, readonly string[]>, bikeOf: ReadonlyMap<string, string>): { line: Who; bill: Who; differ: Reason[]; sure: boolean } {
  const differ: Reason[] = [];
  const theirs = (plate: string | null) => (plate && phonesOf.get(plate)) || [];

  let plate = l.plate ?? b.plate;
  if (l.plate !== null && b.plate !== null && l.plate !== b.plate) {
    // A known plate alone says little (4 or 5 digits, many customers): it must be known with this phone.
    const known = (p: string) => theirs(p).some((x) => x === l.phone || x === b.phone);
    if (!oneOff(l.plate, b.plate)) differ.push('bill_plate');
    else if (known(b.plate) && !known(l.plate)) plate = b.plate;
    else if (again?.plate !== l.plate) differ.push('bill_plate');
    // Else the sổ thu goes first (user, 24/12); the page still says what the hóa đơn was read as.
  }

  let phone = l.phone;
  if (l.phone === null) {
    // Many sổ thu have no phone; the hóa đơn may.
    phone = b.phone;
  } else if (b.phone === null) {
    if (again?.phone !== l.phone) differ.push('bill_phone');
  } else if (b.phone !== l.phone) {
    // A wrong phone is a wrong customer: only a known one settles it.
    const known = [l.phone, b.phone].filter((x) => theirs(plate).includes(x));
    if (oneOff(l.phone, b.phone) && known.length === 1) phone = known[0];
    else differ.push('bill_phone');
  }

  const [mine, other] = [model(l.bike), model(b.bike)];
  let bikes = [l.bike ?? b.bike, b.bike ?? l.bike];
  // "SH" and "SH 150i" are both right; "V 100" and "W100" are one misread letter.
  if (oneOff(mine, other)) bikes = model(bikeOf.get(`${plate} ${phone}`) ?? null) === other ? [b.bike, b.bike] : [l.bike, l.bike];

  const sure = l.amount > 0 && l.amount === b.total && plate !== null && !differ.includes('bill_plate');
  return { line: sure ? { plate, phone, bike: bikes[0] } : { plate: l.plate, phone: l.phone, bike: l.bike }, bill: { plate, phone: differ.includes('bill_phone') ? b.phone : (phone ?? b.phone), bike: bikes[1] }, differ, sure };
}

function likeness(l: Line, b: { plate: string | null; phone: string | null; total: number | null }): number {
  return Number(l.plate !== null && l.plate === b.plate) + Number(l.phone !== null && l.phone === b.phone) + Number(l.amount > 0 && l.amount === b.total);
}
