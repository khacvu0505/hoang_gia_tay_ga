// Fake sổ thu, hóa đơn and customers for the demo. Pure functions: no files, no database. Nobody here is real: every phone is
// 09000 + 5 digits, except the returning customer of the demo papers. Amounts in đồng.
import { BRANCHES } from './generate.ts';

export type Item = { work: string; amount: number };
export type Line = { plate: string; phone: string; bike: string; name: string | null; work: string; cash: number | null; transfer: number | null; bill: { serial: string; items: Item[]; notes: string | null } | null };
export type Page = { code: string; date: string; lines: Line[] };

/** The two stores whose last day comes from the demo papers (docs/demo-papers.md): no sample page for them that day. */
export const PAPER_BRANCHES = ['CN01', 'CN02'];
/** The customer of the live demo paper, who has been here before. */
export const RETURNING = { plate: '28413', phone: '0900012384', bike: 'Vision', name: 'Anh Đức' };
/** Plates and phones written on the demo papers: no sample customer may have them, else the check finds "another phone". */
export const PAPER_PLATES = ['28413', '61527', '7083', '35946', '90218', '47365', '15892', '82641', '53179', '6428', '71935', '24687', '96314', '38526'];

/** Two stores that sell clearly too little, so the demo has something red to look at. */
const SLOW: Record<string, number> = { CN10: 0.8, CN18: 0.84 };

const BIKES = ['Vision', 'Air Blade', 'SH Mode', 'SH 150i', 'Lead', 'Vario', 'Janus', 'Grande', 'NVX', 'Freego', 'PCX', 'Liberty'];
const NAMES = ['An', 'Bình', 'Châu', 'Dũng', 'Hà', 'Hải', 'Hoa', 'Hùng', 'Khoa', 'Lan', 'Long', 'Mai', 'Nam', 'Phúc', 'Quân', 'Tâm', 'Thảo', 'Trung', 'Tuấn', 'Vy', 'Yến'];
/** Small jobs, [work, from, to] in thousand đồng. */
const SMALL: [string, number, number][] = [
  ['Thay nhớt', 120, 190], ['Nhớt máy + nhớt hộp số', 170, 260], ['Vệ sinh nồi', 150, 280], ['Thay bố thắng trước', 150, 280], ['Thay bugi', 70, 180],
  ['Vệ sinh kim phun', 200, 350], ['Thay lọc gió', 90, 180], ['Vá vỏ', 30, 60], ['Thay vỏ sau', 480, 850], ['Thay bình ắc quy', 380, 680],
];
/** Parts of a bigger repair, written on a hóa đơn. */
const BIG: [string, number, number][] = [
  ['Thay bộ nồi trước', 650, 1200], ['Thay dây curoa', 350, 750], ['Thay bi nồi', 180, 350], ['Thay bố ba càng', 350, 700], ['Làm máy', 900, 1800],
  ['Thay phuộc sau', 600, 1200], ['Thay nước mát', 90, 160], ['Vệ sinh họng ga', 150, 250], ['Thay nhớt', 120, 190],
];
const NOTES = ['Vỏ sau sắp mòn, nên thay lần tới', 'Bố thắng còn khoảng 30%', 'Bình ắc quy yếu, theo dõi thêm', 'Hẹn kiểm tra lại sau 1.000 km'];

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && addDays(s, 0) === s;

/** Sổ thu pages from the 1st of the month of `to` up to `to`, and a few older visits of the returning customer. */
export function generateSales(to: string): Page[] {
  if (!isDay(to)) throw new Error(`Not a day: ${to}`);
  // By month, not by day: the days before stay the same when the file is made again tomorrow.
  const r = random(hash(`sales|${to.slice(0, 7)}`));
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)];
  const price = ([work, a, b]: [string, number, number]): Item => ({ work, amount: Math.round(int(a, b) / 10) * 10_000 });

  type Who = Pick<Line, 'plate' | 'phone' | 'bike' | 'name'>;
  const plates = new Set(PAPER_PLATES);
  const pool: Who[] = [];
  const newcomer = (): Who => {
    let plate: string;
    do plate = String(int(10_000, 99_999));
    while (plates.has(plate));
    plates.add(plate);
    let phone: string;
    // 7919 and 100000 share no factor: every customer gets another number.
    let n = pool.length + 1;
    do phone = `09000${String((n * 7919) % 100_000).padStart(5, '0')}`;
    while (phone === RETURNING.phone && (n += 50_000));
    const who = { plate, phone, bike: pick(BIKES), name: r() < 0.6 ? `${pick(['Anh', 'Chị'])} ${pick(NAMES)}` : null };
    pool.push(who);
    return who;
  };
  const serials = new Map<string, number>();
  const visit = (code: string, who: Who, items: Item[] | null): Line => {
    const single = items ? null : price(pick(SMALL));
    const total = items ? items.reduce((a, i) => a + i.amount, 0) : single!.amount;
    const byTransfer = r() < 0.45;
    const serial = (serials.get(code) ?? 0) + 1;
    if (items) serials.set(code, serial);
    return {
      ...who,
      work: single?.work ?? 'Bill',
      cash: byTransfer ? null : total,
      transfer: byTransfer ? total : null,
      bill: items && { serial: String(serial).padStart(3, '0'), items, notes: r() < 0.5 ? pick(NOTES) : null },
    };
  };
  const bigJob = (): Item[] => [...new Set(Array.from({ length: int(2, 4) }, () => pick(BIG)))].map(price);

  const older: Page[] = [
    { code: 'CN17', date: addDays(to, -96), lines: [visit('CN17', RETURNING, null)] },
    { code: 'CN01', date: addDays(to, -47), lines: [visit('CN01', RETURNING, [{ work: 'Thay dây curoa', amount: 450_000 }, { work: 'Thay bi nồi', amount: 220_000 }, { work: 'Kiểm tra thắng', amount: 0 }])] },
  ];
  const pages: Page[] = [];
  for (let date = `${to.slice(0, 8)}01`; date <= to; date = addDays(date, 1)) {
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    for (const { code } of BRANCHES) {
      if (date === to && PAPER_BRANCHES.includes(code)) continue;
      // The first number of suggestedTarget() in apps/web/src/sales/sales.ts: revenue lands near the suggested KPI, some above, some below.
      const base = (8_000_000 + random(hash(code))() * 8_000_000) * (SLOW[code] ?? 1);
      const goal = base * (day === 0 || day === 6 ? 1.15 : 1) * (0.75 + r() * 0.5);
      const lines: Line[] = [];
      for (let sum = 0; goal - sum > 250_000; ) {
        const known = pool.length > 50 && r() < 0.12 ? pick(pool) : null;
        const who = known && !lines.some((l) => l.phone === known.phone) ? known : newcomer();
        const line = visit(code, who, r() < 0.22 ? bigJob() : null);
        lines.push(line);
        sum += (line.cash ?? 0) + (line.transfer ?? 0);
      }
      pages.push({ code, date, lines });
    }
  }
  return [...older, ...pages];
}

/**
 * Customers whose last repair was long ago, for Marketing (3, 6, 12 months): about 11 a day over the 13 months before the month of `to`,
 * never before 1 January of last year (the older totals start there). A generator of its own, so the month above does not change.
 */
export function generateOldVisits(to: string): Page[] {
  if (!isDay(to)) throw new Error(`Not a day: ${to}`);
  const [year, month] = to.split('-').map(Number);
  const start = [new Date(Date.UTC(year, month - 1 - 13, 1)).toISOString().slice(0, 10), `${year - 1}-01-01`].sort()[1];
  const r = random(hash(`old|${to.slice(0, 7)}`));
  const pick = <T>(list: readonly T[]): T => list[Math.floor(r() * list.length)];
  const pages: Page[] = [];
  const plates = new Set(PAPER_PLATES);
  let n = 20_000; // the customers of the month count from 1 and never get this far, so no phone comes twice
  for (let date = start; date < `${to.slice(0, 8)}01`; date = addDays(date, 1)) {
    for (const { code } of BRANCHES) {
      if (r() < 0.5) continue;
      let phone: string;
      do phone = `09000${String((++n * 7919) % 100_000).padStart(5, '0')}`;
      while (phone === RETURNING.phone);
      let plate: string; // four digits: the month only has five
      do plate = String(1000 + Math.floor(r() * 9000));
      while (plates.has(plate));
      plates.add(plate);
      const [work, a, b] = pick(SMALL);
      const amount = Math.round((a + r() * (b - a)) / 10) * 10_000;
      const byTransfer = r() < 0.45;
      const name = r() < 0.6 ? `${pick(['Anh', 'Chị'])} ${pick(NAMES)}` : null;
      pages.push({ code, date, lines: [{ plate, phone, bike: pick(BIKES), name, work, cash: byTransfer ? null : amount, transfer: byTransfer ? amount : null, bill: null }] });
    }
  }
  return pages;
}

export type DayTotal = { code: string; date: string; cash: number; transfer: number };
/** The work on a made-up line that stands for a whole day. */
export const WHOLE_DAY = 'Số mẫu cộng cả ngày';

/** One total per branch and day, from 1 January of last year to the end of last month: only so that Kinh doanh has older periods to compare with. */
export function generateHistory(to: string): DayTotal[] {
  if (!isDay(to)) throw new Error(`Not a day: ${to}`);
  const [year, month] = to.split('-').map(Number);
  /** -1 to 1, always the same for the same words. */
  const wobble = (...key: (string | number)[]) => random(hash(['history', ...key].join('|')))() * 2 - 1;
  const out: DayTotal[] = [];
  for (let date = `${year - 1}-01-01`; date < `${to.slice(0, 8)}01`; date = addDays(date, 1)) {
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    const m = date.slice(0, 7);
    const monthsAgo = (year - Number(date.slice(0, 4))) * 12 + month - Number(date.slice(5, 7));
    // The shops grow slowly; 1.04: the pages above always end a little over their goal.
    const level = 1.04 * (1 - 0.007 * monthsAgo) * (1 + 0.04 * wobble(m)) * (day === 0 || day === 6 ? 1.15 : 1);
    for (const { code } of BRANCHES) {
      const base = (8_000_000 + random(hash(code))() * 8_000_000) * (SLOW[code] ?? 1);
      const total = Math.round((base * level * (1 + 0.06 * wobble(m, code)) * (1 + 0.25 * wobble(date, code))) / 10_000);
      const transfer = Math.round(total * 0.45);
      out.push({ code, date, cash: (total - transfer) * 10_000, transfer: transfer * 10_000 });
    }
  }
  return out;
}

/** The totals without the visits that are loaded as pages of their own: together a day is worth the same as before. */
export function lessVisits(days: DayTotal[], pages: Page[]): DayTotal[] {
  const own = new Map<string, { cash: number; transfer: number }>();
  for (const p of pages) {
    const sum = own.get(p.code + p.date) ?? { cash: 0, transfer: 0 };
    for (const l of p.lines) {
      sum.cash += l.cash ?? 0;
      sum.transfer += l.transfer ?? 0;
    }
    own.set(p.code + p.date, sum);
  }
  return days.map((d) => ({ ...d, cash: d.cash - (own.get(d.code + d.date)?.cash ?? 0), transfer: d.transfer - (own.get(d.code + d.date)?.transfer ?? 0) }));
}

const text = (v: string | null) => (v === null ? 'NULL' : `'${v.replaceAll("'", "''")}'`);
const num = (v: number | null) => (v === null ? 'NULL' : String(v));
const rows = (list: string[]) => list.map((x) => `  (${x})`).join(',\n');

/** For an EMPTY sổ thu only: it stops, and changes nothing, when there is already a page or a customer. */
export function toSalesSql(pages: Page[]): string {
  const customers = new Map<string, { id: number; name: string | null; plate: string; bike: string; from: string }>();
  const pageRows: string[] = [];
  const lineRows: string[] = [];
  const billRows: string[] = [];
  const itemRows: string[] = [];
  pages.forEach((p, i) => {
    const pageId = i + 1;
    const total = (k: 'cash' | 'transfer') => p.lines.reduce((a, l) => a + (l[k] ?? 0), 0);
    pageRows.push(`${pageId}, ${text(p.code)}, DATE ${text(p.date)}, ${total('cash')}, ${total('transfer')}, ${total('cash') + total('transfer')}`);
    p.lines.forEach((l, n) => {
      let c = customers.get(l.phone);
      if (!c) customers.set(l.phone, (c = { id: customers.size + 1, name: l.name, plate: l.plate, bike: l.bike, from: p.date }));
      const lineId = lineRows.length + 1;
      // One bike per customer, so the bike has the customer's id.
      lineRows.push(`${lineId}, ${pageId}, ${n + 1}, ${text(l.plate)}, ${text(l.phone)}, ${text(l.bike)}, ${text(l.work)}, ${l.bill !== null}, ${num(l.cash)}::int, ${num(l.transfer)}::int, ${c.id}`);
      if (!l.bill) return;
      const billId = billRows.length + 1;
      billRows.push(`${billId}, ${text(p.code)}, ${lineId}, ${text(l.bill.serial)}, DATE ${text(p.date)}, ${text(l.plate)}, ${text(l.phone)}, ${text(l.bike)}, ${text(l.name)}, ${l.bill.items.reduce((a, x) => a + x.amount, 0)}, ${text(l.bill.notes)}`);
      l.bill.items.forEach((x, k) => itemRows.push(`${billId}, ${k + 1}, ${text(x.work)}, ${x.amount}`));
    });
  });
  const people = [...customers].map(([phone, c]) => ({ phone, ...c }));
  const next = (table: string) => `SELECT setval(pg_get_serial_sequence('core.${table}', 'id'), (SELECT max(id) FROM core.${table}));`;
  return `-- Fake sổ thu, hóa đơn and customers for the demo. Generated by packages/seed. Not real people. No photo = sample.
BEGIN;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM core.ledger_page) OR EXISTS (SELECT 1 FROM core.customer) OR EXISTS (SELECT 1 FROM core.repair_bill) THEN
    RAISE EXCEPTION 'There is already a sổ thu, a hóa đơn or a customer. Nothing was loaded.';
  END IF;
END $$;

INSERT INTO core.customer (id, phone, name, created_at) VALUES
${rows(people.map((c) => `${c.id}, ${text(c.phone)}, ${text(c.name)}, ${text(`${c.from} 12:00+07`)}`))};

INSERT INTO core.vehicle (id, customer_id, plate, bike) VALUES
${rows(people.map((c) => `${c.id}, ${c.id}, ${text(c.plate)}, ${text(c.bike)}`))};

INSERT INTO core.ledger_page (id, branch_id, date, written_cash, written_transfer, written_income)
SELECT v.id, b.id, v.date, v.cash, v.transfer, v.income
FROM (VALUES
${rows(pageRows)}
) AS v(id, code, date, cash, transfer, income)
JOIN core.branch b ON b.code = v.code;

INSERT INTO core.ledger_line (id, page_id, row_no, plate, phone, bike, work, is_bill, cash, transfer, status, reasons, customer_id, vehicle_id, confirmed_at)
SELECT v.id, v.page_id, v.row_no, v.plate, v.phone, v.bike, v.work, v.is_bill, v.cash, v.transfer, 'confirmed', '{}', v.customer_id, v.customer_id, (p.date + TIME '21:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM (VALUES
${rows(lineRows)}
) AS v(id, page_id, row_no, plate, phone, bike, work, is_bill, cash, transfer, customer_id)
JOIN core.ledger_page p ON p.id = v.page_id;

INSERT INTO core.repair_bill (id, branch_id, line_id, serial, date, plate, phone, bike, customer_name, written_total, notes, status, reasons)
SELECT v.id, b.id, v.line_id, v.serial, v.date, v.plate, v.phone, v.bike, v.name, v.total, v.notes, 'confirmed', '{}'
FROM (VALUES
${rows(billRows)}
) AS v(id, code, line_id, serial, date, plate, phone, bike, name, total, notes)
JOIN core.branch b ON b.code = v.code;

INSERT INTO core.repair_bill_item (bill_id, no, work, amount) VALUES
${rows(itemRows)};

${['customer', 'vehicle', 'ledger_page', 'ledger_line', 'repair_bill'].map(next).join('\n')}

COMMIT;
`;
}

/** Adds the older days to a database that has the branches. Safe to run again: a day that has a photo or its total already is left alone. */
export function toHistorySql(days: DayTotal[]): string {
  return `-- Fake revenue of older days, one line per branch and day. Generated by packages/seed. No photo = sample. Safe to run again.
BEGIN;

WITH added AS (
  INSERT INTO core.ledger_page (branch_id, date, written_cash, written_transfer, written_income)
  SELECT b.id, v.date, v.cash, v.transfer, v.cash + v.transfer
  FROM (VALUES
${rows(days.map((d) => `${text(d.code)}, DATE ${text(d.date)}, ${d.cash}, ${d.transfer}`))}
  ) AS v(code, date, cash, transfer)
  JOIN core.branch b ON b.code = v.code
  WHERE NOT EXISTS (
    SELECT 1 FROM core.ledger_page p
    WHERE p.branch_id = b.id AND p.date = v.date
      AND (p.photo_id IS NOT NULL OR EXISTS (SELECT 1 FROM core.ledger_line l WHERE l.page_id = p.id AND l.work = ${text(WHOLE_DAY)}))
  )
  RETURNING id, date, written_cash, written_transfer
)
INSERT INTO core.ledger_line (page_id, row_no, work, is_bill, cash, transfer, status, reasons, confirmed_at)
SELECT id, 1, ${text(WHOLE_DAY)}, false, written_cash, written_transfer, 'confirmed', '{}', (date + TIME '21:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM added;

COMMIT;
`;
}

/**
 * The older customers (generateOldVisits) for a database that is in use: adds them, takes their money out of the whole-day lines, touches nothing
 * else. A day without a whole-day line is left alone. Stops when they are there already.
 */
export function toOldVisitsSql(pages: Page[]): string {
  const visits = pages.flatMap((p) => p.lines.map((l) => `${text(p.code)}, DATE ${text(p.date)}, ${text(l.phone)}, ${text(l.name)}, ${text(l.plate)}, ${text(l.bike)}, ${text(l.work)}, ${num(l.cash)}::int, ${num(l.transfer)}::int`));
  return `-- Fake customers whose last repair was long ago, for a database that has the sample revenue. Generated by packages/seed. Only adds.
BEGIN;

CREATE TEMP TABLE old_visit ON COMMIT DROP AS
SELECT * FROM (VALUES
${rows(visits)}
) AS v(code, date, phone, name, plate, bike, work, cash, transfer);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM core.customer c JOIN old_visit v ON v.phone = c.phone) THEN
    RAISE EXCEPTION 'The older sample customers are there already. Nothing was loaded.';
  END IF;
END $$;

DELETE FROM old_visit v WHERE NOT EXISTS (
  SELECT 1 FROM core.ledger_line l JOIN core.ledger_page p ON p.id = l.page_id JOIN core.branch b ON b.id = p.branch_id
  WHERE b.code = v.code AND p.date = v.date AND p.photo_id IS NULL AND l.work = ${text(WHOLE_DAY)}
);

INSERT INTO core.customer (phone, name, created_at)
SELECT v.phone, v.name, (v.date + TIME '12:00') AT TIME ZONE 'Asia/Ho_Chi_Minh' FROM old_visit v;

INSERT INTO core.vehicle (customer_id, plate, bike)
SELECT c.id, v.plate, v.bike FROM old_visit v JOIN core.customer c ON c.phone = v.phone;

WITH taken AS (
  UPDATE core.ledger_line l SET cash = l.cash - COALESCE(v.cash, 0), transfer = l.transfer - COALESCE(v.transfer, 0)
  FROM old_visit v JOIN core.branch b ON b.code = v.code JOIN core.ledger_page p ON p.branch_id = b.id AND p.date = v.date AND p.photo_id IS NULL
  WHERE l.page_id = p.id AND l.work = ${text(WHOLE_DAY)}
  RETURNING l.page_id, l.cash, l.transfer
)
UPDATE core.ledger_page p SET written_cash = t.cash, written_transfer = t.transfer, written_income = t.cash + t.transfer
FROM taken t WHERE p.id = t.page_id;

WITH added AS (
  INSERT INTO core.ledger_page (branch_id, date, written_cash, written_transfer, written_income)
  SELECT b.id, v.date, COALESCE(v.cash, 0), COALESCE(v.transfer, 0), COALESCE(v.cash, 0) + COALESCE(v.transfer, 0)
  FROM old_visit v JOIN core.branch b ON b.code = v.code
  RETURNING id, branch_id, date
)
INSERT INTO core.ledger_line (page_id, row_no, plate, phone, bike, work, is_bill, cash, transfer, status, reasons, customer_id, vehicle_id, confirmed_at)
SELECT a.id, 1, v.plate, v.phone, v.bike, v.work, false, v.cash, v.transfer, 'confirmed', '{}', c.id, w.id, (v.date + TIME '21:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM added a
JOIN core.branch b ON b.id = a.branch_id
JOIN old_visit v ON v.code = b.code AND v.date = a.date
JOIN core.customer c ON c.phone = v.phone
JOIN core.vehicle w ON w.customer_id = c.id;

COMMIT;
`;
}
