import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRANCHES } from '../src/generate.ts';
import { generateHistory, generateOldVisits, generateSales, isDay, lessVisits, PAPER_BRANCHES, PAPER_PLATES, RETURNING, toHistorySql, toOldVisitsSql, toSalesSql } from '../src/sales.ts';

const TO = '2026-12-22';
const pages = generateSales(TO);
const month = pages.filter((p) => p.date >= '2026-12-01');
const paid = (l: (typeof pages)[number]['lines'][number]) => (l.cash ?? 0) + (l.transfer ?? 0);

test('the same day gives the same file', () => assert.equal(toSalesSql(generateSales(TO)), toSalesSql(pages)));

test('one page per branch and day from the 1st, except the last day of the two stores on the demo papers', () => {
  assert.equal(month.length, BRANCHES.length * 22 - PAPER_BRANCHES.length);
  assert.equal(new Set(month.map((p) => p.code + p.date)).size, month.length);
  assert.deepEqual(BRANCHES.map((b) => b.code).filter((c) => !month.some((p) => p.code === c && p.date === TO)), PAPER_BRANCHES);
  assert.ok(month.every((p) => p.lines.length > 0));
});

test('every line would pass the rules of the app, and a hóa đơn adds up to its line', () => {
  for (const l of pages.flatMap((p) => p.lines)) {
    assert.match(l.phone, /^09000\d{5}$/);
    assert.match(l.plate, /^\d{4,5}$/);
    assert.ok(paid(l) > 0);
    if (l.bill) assert.equal(l.bill.items.reduce((a, i) => a + i.amount, 0), paid(l));
  }
});

test('one plate per phone; the plates of the demo papers are free, only the returning customer was here before', () => {
  const plateOf = new Map<string, string>();
  for (const l of pages.flatMap((p) => p.lines)) {
    assert.equal(plateOf.get(l.phone) ?? l.plate, l.plate);
    plateOf.set(l.phone, l.plate);
  }
  assert.equal(new Set(plateOf.values()).size, plateOf.size);
  assert.deepEqual([...plateOf].filter(([, p]) => PAPER_PLATES.includes(p)), [[RETURNING.phone, RETURNING.plate]]);
  assert.equal(pages.flatMap((p) => p.lines).filter((l) => l.phone === RETURNING.phone).length, 2);
});

test('the 1st of a month works, a wrong day is refused', () => {
  assert.equal(generateSales('2027-01-01').filter((p) => p.date === '2027-01-01').length, 20);
  assert.ok(isDay('2028-02-29'));
  for (const d of ['2026-02-30', '22/12/2026', '']) assert.throws(() => generateSales(d));
});

test('older days: one total per branch and day, from last year to the end of last month, near the level of this month', () => {
  const old = generateHistory(TO);
  assert.equal(old.length, BRANCHES.length * (365 + 334));
  assert.equal(new Set(old.map((d) => d.code + d.date)).size, old.length);
  assert.deepEqual([old[0].date, old.at(-1)!.date], ['2025-01-01', '2026-11-30']);
  assert.ok(old.every((d) => d.cash > 0 && d.transfer > 0 && (d.cash + d.transfer) % 10_000 === 0));
  // The first 22 days of November against December, without the two stores that miss a day.
  const sum = (list: number[]) => list.reduce((a, x) => a + x, 0);
  const same = (code: string) => !PAPER_BRANCHES.includes(code);
  const december = sum(month.filter((p) => same(p.code)).flatMap((p) => p.lines.map(paid)));
  const november = sum(old.filter((d) => same(d.code) && d.date >= '2026-11-01' && d.date <= '2026-11-22').map((d) => d.cash + d.transfer));
  assert.ok(Math.abs(december / november - 1) < 0.15, `${december / november}`);
  assert.equal(toHistorySql(generateHistory(TO)), toHistorySql(old));
  assert.equal(generateHistory('2027-01-15').at(-1)!.date, '2026-12-31');
});

test('older customers: every day has some to write to, nobody twice, and a day is worth the same as before', () => {
  const old = generateOldVisits(TO);
  assert.deepEqual([old[0].date, old.at(-1)!.date], ['2025-11-01', '2026-11-30']);
  assert.equal(new Set(old.map((p) => p.date)).size, 395);
  assert.deepEqual(generateOldVisits('2026-12-02'), old); // the same all month
  const lines = [...pages, ...old].flatMap((p) => p.lines);
  const mine = old.flatMap((p) => p.lines);
  for (const k of ['phone', 'plate'] as const) {
    assert.equal(new Set(mine.map((l) => l[k])).size, mine.length);
    assert.equal(lines.filter((l) => mine.some((m) => m[k] === l[k])).length, mine.length);
  }
  assert.ok(mine.every((l) => /^09000\d{5}$/.test(l.phone) && /^\d{4}$/.test(l.plate) && !PAPER_PLATES.includes(l.plate) && paid(l) > 0 && l.bill === null));

  const days = generateHistory(TO);
  const less = lessVisits(days, [...pages, ...old]);
  const sum = (list: { cash: number; transfer: number }[]) => list.reduce((a, d) => a + d.cash + d.transfer, 0);
  const before = pages.filter((p) => p.date < '2026-12-01').flatMap((p) => p.lines);
  assert.equal(sum(less), sum(days) - [...mine, ...before].reduce((a, l) => a + paid(l), 0));
  assert.ok(less.every((d) => d.cash > 0 && d.transfer > 0));
});

test('in January the older customers do not go further back than the older totals', () => assert.equal(generateOldVisits('2027-01-15')[0].date, '2026-01-01'));

test('the older customers for a database in use: one row each, and no two visits of a branch on one day', () => {
  const old = generateOldVisits(TO);
  assert.equal(new Set(old.map((p) => p.code + p.date)).size, old.length); // the lines find their page by branch and day
  assert.equal(toOldVisitsSql(old).match(/^  \('CN\d\d', DATE /gm)!.length, old.length);
});
