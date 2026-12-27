import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AWAY, DEFAULT_RULE, generate, toAwaySql, toCsv, toSeedSql, workDays, type Options } from '../src/generate.ts';

const opts: Options = { seed: 42, from: '2026-12-07', days: 14, badRate: 0.05, daysOff: [] };
const TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

test('same seed gives the same files', () => {
  assert.equal(toCsv(generate(opts).rows), toCsv(generate(opts).rows));
  assert.notEqual(toCsv(generate(opts).rows), toCsv(generate({ ...opts, seed: 7 }).rows));
});

test('22 branches (CN01–CN22), 5–9 staff each, unique codes', () => {
  const g = generate(opts);
  assert.equal(g.branches.length, 22);
  assert.deepEqual(g.branches.map((b) => b.code), Array.from({ length: 22 }, (_, i) => `CN${String(i + 1).padStart(2, '0')}`));
  assert.equal(new Set(g.branches.map((b) => b.name)).size, 22);
  assert.equal(new Set(g.staff.map((s) => s.code)).size, g.staff.length);
  for (const b of g.branches) {
    const n = g.staff.filter((s) => s.branchCode === b.code).length;
    assert.ok(n >= 5 && n <= 9, `${b.code}: ${n} staff`);
  }
});

test('no days off: 14 days from Mon 2026-12-07 include both Sundays; a day off is still skipped when asked', () => {
  const days = workDays('2026-12-07', 14, []);
  assert.equal(days.length, 14);
  assert.ok(days.includes('2026-12-13') && days.at(-1) === '2026-12-20');
  assert.equal(workDays('2026-12-07', 14, [0]).length, 12);
  assert.throws(() => workDays('not-a-date', 1, []));
});

test('bad rows are about 5% and every kind appears', () => {
  const g = generate(opts);
  const good = g.rows.length - g.errors.length;
  const rate = g.errors.length / good;
  assert.ok(rate > 0.04 && rate < 0.06, `rate ${rate}`);
  const kinds = new Set(g.errors.map((e) => e.reason));
  assert.deepEqual([...kinds].sort(), ['bad_time', 'bad_type', 'duplicate', 'missing_field', 'unknown_staff']);
});

test('each error row really has its problem; every other row is clean', () => {
  const g = generate(opts);
  const known = new Set(g.staff.map((s) => s.code));
  const bad = new Map(g.errors.map((e) => [e.rowNo, e.reason]));
  const seen = new Set<string>();
  g.rows.forEach((r, i) => {
    const key = `${r.staff_code}|${r.punch_time}`;
    const reason = bad.get(i + 1);
    switch (reason) {
      case 'missing_field':
        assert.ok(r.staff_code === '' || r.punch_time === '', `row ${i + 1}`);
        break;
      case 'unknown_staff':
        assert.ok(!known.has(r.staff_code), `row ${i + 1}`);
        break;
      case 'bad_time':
        assert.ok(!TIME.test(r.punch_time) || r.punch_time.includes('25:61'), `row ${i + 1}`);
        break;
      case 'bad_type':
        assert.ok(r.type !== 'in' && r.type !== 'out', `row ${i + 1}`);
        break;
      case 'duplicate':
        assert.ok(seen.has(key), `row ${i + 1} duplicates nothing above it`);
        break;
      default:
        assert.ok(known.has(r.staff_code) && TIME.test(r.punch_time) && ['in', 'out'].includes(r.type), `row ${i + 1}`);
        assert.ok(!seen.has(key), `row ${i + 1} is a duplicate but not listed`);
    }
    if (reason === undefined) seen.add(key);
  });
});

test('truth matches the good punches under the default rule', () => {
  const g = generate(opts);
  const bad = new Set(g.errors.map((e) => e.rowNo));
  const byDay = new Map<string, { ins: string[]; outs: string[] }>();
  g.rows.forEach((r, i) => {
    if (bad.has(i + 1)) return;
    const k = `${r.punch_time.slice(0, 10)}|${r.staff_code}`;
    const d = byDay.get(k) ?? { ins: [], outs: [] };
    (r.type === 'in' ? d.ins : d.outs).push(r.punch_time.slice(11));
    byDay.set(k, d);
  });
  const lateLine = `${DEFAULT_RULE.lateAfter}:00`;
  const earlyLine = `${DEFAULT_RULE.earlyBefore}:00`;
  for (const t of g.truth) {
    const d = byDay.get(`${t.date}|${t.staffCode}`);
    if (t.status === 'absent') {
      assert.equal(d, undefined);
      continue;
    }
    assert.ok(d && d.ins.length > 0);
    const firstIn = d.ins.sort()[0];
    assert.equal(t.status === 'late', firstIn > lateLine, `${t.date} ${t.staffCode} in ${firstIn}`);
    assert.equal(t.missingOut, d.outs.length === 0);
    if (!t.missingOut) assert.equal(t.early, d.outs.sort().at(-1)! < earlyLine);
  }
  assert.ok(g.truth.some((t) => t.status === 'late'));
  assert.ok(g.truth.some((t) => t.status === 'absent'));
  assert.ok(g.truth.some((t) => t.early));
  assert.ok(g.truth.some((t) => t.missingOut));
});

test('some people punch at another branch, from one day to two weeks; everybody else at their own', () => {
  const g = generate(opts);
  const home = new Map(g.staff.map((s) => [s.code, s.branchCode]));
  const bad = new Set(g.errors.map((e) => e.rowNo));
  const days = new Map<string, Set<string>>();
  g.rows.forEach((r, i) => {
    if (bad.has(i + 1) || r.branch_code === home.get(r.staff_code)) return;
    const k = `${r.staff_code} ${r.branch_code}`;
    days.set(k, (days.get(k) ?? new Set()).add(r.punch_time.slice(0, 10)));
  });
  assert.deepEqual(Object.fromEntries([...days].map(([k, d]) => [k, d.size]).sort()), {
    'NV004 CN02': 3, 'NV013 CN05': 14, 'NV036 CN03': 2, 'NV058 CN12': 7, 'NV077 CN16': 6, 'NV077 CN19': 2, 'NV120 CN15': 10, 'NV139 CN14': 1,
  });
  for (const a of AWAY) assert.notEqual(a.to, home.get(a.staffCode));
  // demo-reset.sh waits for 4118 punches.
  assert.deepEqual([g.rows.length - g.errors.length, g.errors.length], [4118, 206]);
});

test('the SQL for a loaded database names the sample people and checks them first', () => {
  const sql = toAwaySql(generate(opts).staff);
  assert.match(sql, /\('NV013', 'Lê Minh Bình', 'CN02', 'CN05', DATE '2026-12-07', DATE '2026-12-20'\)/);
  assert.ok(sql.indexOf('RAISE EXCEPTION') < sql.indexOf('UPDATE core.punch'));
});

test('CSV quotes fields with commas or quotes', () => {
  const csv = toCsv([{ staff_code: 'A,B', branch_code: 'say "hi"', punch_time: 'x', type: 'in' }]);
  assert.equal(csv, 'staff_code,branch_code,punch_time,type\n"A,B","say ""hi""",x,in\n');
});

test('seed SQL is safe to run twice and escapes quotes', () => {
  const sql = toSeedSql([{ code: 'CN01', name: "O'Brien" }], [], '2026-01-01');
  assert.match(sql, /'O''Brien'/);
  assert.match(sql, /ON CONFLICT \(code\) DO NOTHING/);
  assert.match(sql, /WHERE NOT EXISTS/);
  assert.match(sql, /^BEGIN;$/m);
  assert.match(sql, /^COMMIT;$/m);
});

test('rejects bad options', () => {
  assert.throws(() => generate({ ...opts, days: 0 }));
  assert.throws(() => generate({ ...opts, badRate: 0.9 }));
});
