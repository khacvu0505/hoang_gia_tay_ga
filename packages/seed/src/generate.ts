// Fake attendance data for the demo. Pure functions: no files, no database.
// Times in the CSV are local Vietnam time with no offset ("YYYY-MM-DD HH:mm:ss"),
// like most attendance machine exports. The upload API reads them as Asia/Ho_Chi_Minh.

export type Branch = { code: string; name: string };
export type Staff = { code: string; name: string; branchCode: string; profile: Profile };
export type Profile = 'punctual' | 'sometimes_late' | 'often_late';
export type PunchType = 'in' | 'out';

/** One CSV line. Fields are strings because bad rows may hold anything. */
export type CsvRow = { staff_code: string; branch_code: string; punch_time: string; type: string };

export type ErrorReason = 'missing_field' | 'unknown_staff' | 'bad_time' | 'bad_type' | 'duplicate';

/** What the generator meant for one person on one work day, under the default rule. */
export type DayTruth = {
  date: string;
  staffCode: string;
  status: 'on_time' | 'late' | 'absent';
  early: boolean;
  missingOut: boolean;
};

export type Options = {
  seed: number;
  /** First day, YYYY-MM-DD. */
  from: string;
  days: number;
  /** Bad rows as a share of good rows, e.g. 0.05. */
  badRate: number;
  /** Days of week with no work (0 = Sunday). */
  daysOff: number[];
};

export type Generated = {
  branches: Branch[];
  staff: Staff[];
  rows: CsvRow[];
  /** 1-based row numbers (header not counted) that must land in the error queue. */
  errors: { rowNo: number; reason: ErrorReason }[];
  truth: DayTruth[];
};

/** Default rule the truth is computed with. Must match the seeded core.rule. */
export const DEFAULT_RULE = { lateAfter: '07:30', graceMin: 0, earlyBefore: '17:30' } as const;

// The client's 22 branches (names and streets from their public site, read 2026-12-20), in the site's order:
// Tay Ga Hoàng Gia CN01–05, Nồi Tay Ga CN06–19, Sài Gòn Tay Ga CN20–22. Staff and punches stay fake.
export const BRANCHES: Branch[] = [
  { code: 'CN01', name: 'Tay Ga Hoàng Gia · 394 Nguyễn Chí Thanh' },
  { code: 'CN02', name: 'Tay Ga Hoàng Gia · 187 Nguyễn Chí Thanh' },
  { code: 'CN03', name: 'Tay Ga Hoàng Gia · 135 Nguyễn Chí Thanh' },
  { code: 'CN04', name: 'Tay Ga Hoàng Gia · 126C Trần Bình Trọng' },
  { code: 'CN05', name: 'Tay Ga Hoàng Gia · 702 Nguyễn Đình Chiểu' },
  { code: 'CN06', name: 'Nồi Tay Ga · 51 Nguyễn Hữu Cầu' },
  { code: 'CN07', name: 'Nồi Tay Ga · Lô F C/c Ngô Gia Tự' },
  { code: 'CN08', name: 'Nồi Tay Ga · 26 Xô Viết Nghệ Tĩnh' },
  { code: 'CN09', name: 'Nồi Tay Ga · 353 Nguyễn Thái Bình' },
  { code: 'CN10', name: 'Nồi Tay Ga · 533 Cách Mạng Tháng Tám' },
  { code: 'CN11', name: 'Nồi Tay Ga · 140 Lê Văn Sỹ' },
  { code: 'CN12', name: 'Nồi Tay Ga · 242A Lãnh Binh Thăng' },
  { code: 'CN13', name: 'Nồi Tay Ga · 249 Minh Phụng' },
  { code: 'CN14', name: 'Nồi Tay Ga · 900 Tỉnh Lộ 10' },
  { code: 'CN15', name: 'Nồi Tay Ga · 513 Phạm Văn Đồng' },
  { code: 'CN16', name: 'Nồi Tay Ga · 93 Trịnh Đình Thảo' },
  { code: 'CN17', name: 'Nồi Tay Ga · 120 Nguyễn Xí' },
  { code: 'CN18', name: 'Nồi Tay Ga · 222 Bình Long' },
  { code: 'CN19', name: 'Nồi Tay Ga · 563 Quang Trung' },
  { code: 'CN20', name: 'Sài Gòn Tay Ga · 1226 Tỉnh Lộ 10' },
  { code: 'CN21', name: 'Sài Gòn Tay Ga · 398 Lê Quang Định' },
  { code: 'CN22', name: 'Sài Gòn Tay Ga · 75 Ký Con' },
];
const STAFF_PER_BRANCH = [9, 8, 7, 8, 6, 9, 7, 6, 8, 7, 9, 6, 5, 7, 8, 6, 7, 5, 6, 7, 6, 5]; // 152 staff

const FAMILY = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Huỳnh'];
const MIDDLE = ['Văn', 'Thị', 'Minh', 'Ngọc', 'Quốc', 'Thanh', 'Hữu', 'Gia'];
const GIVEN = ['An', 'Bình', 'Châu', 'Dũng', 'Hà', 'Hải', 'Khoa', 'Lan', 'Long', 'Mai', 'Nam', 'Phúc', 'Quân', 'Tâm', 'Thảo', 'Trung', 'Vy', 'Yến'];

// Chances per work day, by profile.
const LATE_CHANCE: Record<Profile, number> = { punctual: 0.03, sometimes_late: 0.15, often_late: 0.45 };
const ABSENT_CHANCE = 0.03;
const MISSING_OUT_CHANCE = 0.03;
const EARLY_CHANCE = 0.04;
const DOUBLE_TAP_CHANCE = 0.02;

/**
 * People who help out at another branch: one day, some days, one or two weeks, two branches in one month. Only the branch
 * of their punches changes: no random number is used, so every count and hour of the demo stays the same.
 */
export type Away = { staffCode: string; to: string; from: string; until: string };
export const AWAY: Away[] = [
  { staffCode: 'NV139', to: 'CN14', from: '2026-12-12', until: '2026-12-12' },
  { staffCode: 'NV036', to: 'CN03', from: '2026-12-15', until: '2026-12-16' },
  { staffCode: 'NV004', to: 'CN02', from: '2026-12-09', until: '2026-12-11' },
  { staffCode: 'NV058', to: 'CN12', from: '2026-12-14', until: '2026-12-20' },
  { staffCode: 'NV077', to: 'CN16', from: '2026-12-07', until: '2026-12-12' },
  { staffCode: 'NV077', to: 'CN19', from: '2026-12-18', until: '2026-12-19' },
  { staffCode: 'NV120', to: 'CN15', from: '2026-12-11', until: '2026-12-20' },
  { staffCode: 'NV013', to: 'CN05', from: '2026-12-07', until: '2026-12-20' },
];

/** Where this person punches on this day. */
export const branchOn = (s: Staff, date: string) => AWAY.find((a) => a.staffCode === s.code && a.from <= date && date <= a.until)?.to ?? s.branchCode;

/** Small seeded random generator (mulberry32), so every run gives the same files. */
export function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Seconds after midnight → "HH:mm:ss". */
export function clock(sec: number): string {
  return `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
}

const hm = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 3600 + m * 60;
};

/** Calendar days from `from`, skipping days off. Date math in UTC so no local zone leaks in. */
export function workDays(from: string, days: number, daysOff: number[]): string[] {
  const start = new Date(`${from}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) throw new Error(`Bad date: ${from}`);
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * 86_400_000);
    if (!daysOff.includes(d.getUTCDay())) out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

export function makeStaff(rand: () => number): Staff[] {
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const staff: Staff[] = [];
  const usedNames = new Set<string>();
  let n = 1;
  BRANCHES.forEach((b, i) => {
    for (let k = 0; k < STAFF_PER_BRANCH[i]; k++) {
      let name = '';
      do name = `${pick(FAMILY)} ${pick(MIDDLE)} ${pick(GIVEN)}`;
      while (usedNames.has(name));
      usedNames.add(name);
      const r = rand();
      const profile: Profile = r < 0.6 ? 'punctual' : r < 0.9 ? 'sometimes_late' : 'often_late';
      staff.push({ code: `NV${String(n++).padStart(3, '0')}`, name, branchCode: b.code, profile });
    }
  });
  return staff;
}

type GoodPunch = { staff: Staff; date: string; sec: number; type: PunchType };

export function generate(opts: Options): Generated {
  if (opts.days < 1) throw new Error('days must be at least 1');
  if (opts.badRate < 0 || opts.badRate > 0.5) throw new Error('badRate must be between 0 and 0.5');

  const rand = makeRandom(opts.seed);
  const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const staff = makeStaff(rand);
  const dates = workDays(opts.from, opts.days, opts.daysOff);

  const lateAfter = hm(DEFAULT_RULE.lateAfter) + DEFAULT_RULE.graceMin * 60;
  const earlyBefore = hm(DEFAULT_RULE.earlyBefore);

  const good: GoodPunch[] = [];
  const truth: DayTruth[] = [];

  for (const date of dates) {
    for (const s of staff) {
      if (rand() < ABSENT_CHANCE) {
        truth.push({ date, staffCode: s.code, status: 'absent', early: false, missingOut: false });
        continue;
      }
      // Keep a full minute away from the line, so "late" never depends on seconds.
      // Edge cases (exactly 07:30, grace) belong in the hand-written summary tests.
      const late = rand() < LATE_CHANCE[s.profile];
      const inSec = late ? between(lateAfter + 60, lateAfter + 40 * 60) : between(hm('06:50'), lateAfter - 60);
      good.push({ staff: s, date, sec: inSec, type: 'in' });
      if (rand() < DOUBLE_TAP_CHANCE) good.push({ staff: s, date, sec: inSec + between(5, 120), type: 'in' });

      const missingOut = rand() < MISSING_OUT_CHANCE;
      const early = !missingOut && rand() < EARLY_CHANCE;
      if (!missingOut) {
        const outSec = early ? between(hm('16:30'), earlyBefore - 60) : between(earlyBefore, hm('18:30'));
        good.push({ staff: s, date, sec: outSec, type: 'out' });
      }
      truth.push({ date, staffCode: s.code, status: late ? 'late' : 'on_time', early, missingOut });
    }
  }

  // Machine exports are sorted by time.
  good.sort((a, b) => a.date.localeCompare(b.date) || a.sec - b.sec || a.staff.code.localeCompare(b.staff.code));

  const toRow = (p: GoodPunch): CsvRow => ({
    staff_code: p.staff.code,
    branch_code: branchOn(p.staff, p.date),
    punch_time: `${p.date} ${clock(p.sec)}`,
    type: p.type,
  });

  // Each slot holds one row. Bad rows are extra rows placed next to the row they copy, so the file
  // stays in time order and the good rows (and the truth) never change.
  type Slot = { row: CsvRow; reason?: ErrorReason };
  const slots: Slot[] = good.map((p) => ({ row: toRow(p) }));

  const goodSlots = [...slots];
  const reasons: ErrorReason[] = ['missing_field', 'unknown_staff', 'bad_time', 'bad_type', 'duplicate'];
  const badCount = good.length === 0 ? 0 : Math.round(good.length * opts.badRate);
  for (let i = 0; i < badCount; i++) {
    const reason = reasons[i % reasons.length];
    // Bad rows are built from a good row, so they look like real lines.
    const srcSlot = goodSlots[Math.floor(rand() * goodSlots.length)];
    const src = srcSlot.row;

    let row: CsvRow;
    let at: number;
    switch (reason) {
      case 'missing_field':
        row = rand() < 0.5 ? { ...src, staff_code: '' } : { ...src, punch_time: '' };
        at = slots.indexOf(srcSlot) + between(0, 3);
        break;
      case 'unknown_staff':
        row = { ...src, staff_code: `NV${between(900, 999)}` };
        at = slots.indexOf(srcSlot) + between(0, 3);
        break;
      case 'bad_time': {
        const day = src.punch_time.slice(0, 10);
        const bad = [`${day} 25:61:00`, `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`, 'không rõ'];
        row = { ...src, punch_time: bad[between(0, bad.length - 1)] };
        at = slots.indexOf(srcSlot) + between(0, 3);
        break;
      }
      case 'bad_type':
        row = { ...src, type: [src.type === 'in' ? 'IN1' : 'OUT1', src.type === 'in' ? 'IN1' : 'OUT1', '3'][between(0, 2)] };
        at = slots.indexOf(srcSlot) + between(0, 3);
        break;
      case 'duplicate':
        // Same staff and same second as a row above it: the second copy is the error.
        row = { ...src };
        at = slots.indexOf(srcSlot) + 1 + between(0, 3);
        break;
    }
    slots.splice(Math.min(at, slots.length), 0, { row, reason });
  }

  const errors = slots.flatMap((s, i) => (s.reason ? [{ rowNo: i + 1, reason: s.reason }] : []));
  return { branches: BRANCHES, staff, rows: slots.map((s) => s.row), errors, truth };
}

/** CSV with a header line. Quotes a field only when it needs it. */
export function toCsv(rows: CsvRow[]): string {
  const cols: (keyof CsvRow)[] = ['staff_code', 'branch_code', 'punch_time', 'type'];
  const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n') + '\n';
}

const sqlText = (v: string) => `'${v.replaceAll("'", "''")}'`;

/**
 * The same days at other branches for a database that has the sample file already, without a reset. The user runs it.
 * Safe to run twice. It stops when these codes are not the sample people, so real data is never touched.
 */
export function toAwaySql(staff: Staff[]): string {
  const rows = AWAY.map((a) => {
    const s = staff.find((x) => x.code === a.staffCode)!;
    return `  (${[a.staffCode, s.name, s.branchCode, a.to].map(sqlText).join(', ')}, DATE ${sqlText(a.from)}, DATE ${sqlText(a.until)})`;
  }).join(',\n');
  return `-- Sample people who worked at another branch. Generated by packages/seed. Only core.punch.branch_id changes.
BEGIN;

CREATE TEMP TABLE away (staff_code text, name text, home text, to_code text, d1 date, d2 date) ON COMMIT DROP;
INSERT INTO away VALUES
${rows};

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM away a
    LEFT JOIN core.staff s ON s.code = a.staff_code AND s.name = a.name
    LEFT JOIN core.branch h ON h.id = s.branch_id AND h.code = a.home
    LEFT JOIN core.branch t ON t.code = a.to_code
    WHERE h.id IS NULL OR t.id IS NULL
  ) THEN RAISE EXCEPTION 'This is not the sample data. Nothing was changed.';
  END IF;
END $$;

UPDATE core.punch p SET branch_id = t.id
FROM away a JOIN core.staff s ON s.code = a.staff_code JOIN core.branch t ON t.code = a.to_code
WHERE p.staff_id = s.id AND (p.punch_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN a.d1 AND a.d2;

COMMIT;
`;
}

/**
 * Master data for the user to load by hand (Claude never writes to the database).
 * Safe to run twice: existing codes and an existing global rule are left alone.
 */
export function toSeedSql(branches: Branch[], staff: Staff[], ruleValidFrom: string): string {
  const b = branches.map((x) => `  (${sqlText(x.code)}, ${sqlText(x.name)})`).join(',\n');
  const s = staff.map((x) => `  (${sqlText(x.code)}, ${sqlText(x.name)}, ${sqlText(x.branchCode)})`).join(',\n');
  return `-- Fake master data for the demo. Generated by packages/seed. Not real people.
BEGIN;

INSERT INTO core.branch (code, name) VALUES
${b}
ON CONFLICT (code) DO NOTHING;

INSERT INTO core.staff (code, name, branch_id)
SELECT v.code, v.name, b.id
FROM (VALUES
${s}
) AS v(code, name, branch_code)
JOIN core.branch b ON b.code = v.branch_code
ON CONFLICT (code) DO NOTHING;

INSERT INTO core.rule (branch_id, late_after, grace_min, early_before, valid_from)
SELECT NULL, ${sqlText(DEFAULT_RULE.lateAfter)}, ${DEFAULT_RULE.graceMin}, ${sqlText(DEFAULT_RULE.earlyBefore)}, DATE ${sqlText(ruleValidFrom)}
WHERE NOT EXISTS (SELECT 1 FROM core.rule WHERE branch_id IS NULL);

COMMIT;
`;
}
