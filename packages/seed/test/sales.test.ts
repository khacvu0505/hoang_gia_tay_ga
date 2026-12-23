import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRANCHES } from '../src/generate.ts';
import { generateSales, isDay, PAPER_BRANCHES, PAPER_PLATES, RETURNING, toSalesSql } from '../src/sales.ts';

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
