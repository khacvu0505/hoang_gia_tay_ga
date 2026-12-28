// Writes the demo files into packages/seed/out/. Never touches the database.
// Usage: pnpm --filter @hoanggia/seed gen [--seed 42] [--from 2026-12-07] [--days 14] [--bad 0.05] [--sales-to 2026-12-22]
// The sổ thu runs from the 1st of the month to --sales-to (default: yesterday in Vietnam), so it is another file every day.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { generate, toAwaySql, toCsv, toSeedSql, type Options } from './generate.ts';
import { generateHistory, generateOldVisits, generateSales, lessVisits, toHistorySql, toOldVisitsSql, toSalesSql } from './sales.ts';

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '42' },
    from: { type: 'string', default: '2026-12-07' },
    days: { type: 'string', default: '14' },
    bad: { type: 'string', default: '0.05' },
    'sales-to': { type: 'string', default: new Date(Date.now() + 7 * 3_600_000 - 86_400_000).toISOString().slice(0, 10) },
  },
});

const base: Options = {
  seed: Number(values.seed),
  from: values.from,
  days: Number(values.days),
  badRate: Number(values.bad),
  daysOff: [], // Shops open every day (client, 20/12); holidays/Tết are simply days without data.
};
for (const [k, v] of Object.entries({ seed: base.seed, days: base.days, bad: base.badRate })) {
  if (!Number.isFinite(v)) throw new Error(`--${k} must be a number`);
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
mkdirSync(outDir, { recursive: true });

const main = generate(base);
const lastDay = main.truth.at(-1)?.date ?? base.from;
const mainName = `attendance_${base.from}_${lastDay}.csv`;

// A one-day file for the "upload the next day" step of the demo (same staff, new punches): the day after the last.
const nextFrom = new Date(Date.parse(`${lastDay}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const next = generate({ ...base, seed: base.seed + 1, from: nextFrom, days: 1 });
const nextName = `attendance_${nextFrom}.csv`;

// The month first: its pages and customers keep the ids they always had.
const old = generateOldVisits(values['sales-to']);
const sales = [...generateSales(values['sales-to']), ...old];
const history = lessVisits(generateHistory(values['sales-to']), sales);

const files: Record<string, string> = {
  'sales.sql': toSalesSql(sales),
  'sales-history.sql': toHistorySql(history),
  'old-visits.sql': toOldVisitsSql(old),
  'away.sql': toAwaySql(main.staff),
  'seed.sql': toSeedSql(main.branches, main.staff, '2026-01-01'),
  [mainName]: toCsv(main.rows),
  [nextName]: toCsv(next.rows),
  'expected.json':
    JSON.stringify(
      {
        note: 'What the upload and summary must produce for these files, under the default rule 07:30 / grace 0 / 17:30.',
        files: {
          [mainName]: { rows: main.rows.length, errors: main.errors, truth: main.truth },
          [nextName]: { rows: next.rows.length, errors: next.errors, truth: next.truth },
        },
        staff: main.staff.map(({ code, branchCode, profile }) => ({ code, branchCode, profile })),
      },
      null,
      2,
    ) + '\n',
};
for (const [name, body] of Object.entries(files)) writeFileSync(join(outDir, name), body);

const count = (t: typeof main.truth, f: (d: (typeof t)[number]) => boolean) => t.filter(f).length;
console.log(`Wrote ${Object.keys(files).length} files to ${outDir}`);
console.log(`${mainName}: ${main.rows.length} rows, ${main.errors.length} bad, ${new Set(main.truth.map((t) => t.date)).size} work days`);
console.log(
  `  late ${count(main.truth, (d) => d.status === 'late')}, absent ${count(main.truth, (d) => d.status === 'absent')},` +
    ` early ${count(main.truth, (d) => d.early)}, missing out ${count(main.truth, (d) => d.missingOut)}`,
);
console.log(`${nextName}: ${next.rows.length} rows, ${next.errors.length} bad`);
const lines = sales.flatMap((p) => p.lines);
console.log(`sales.sql: sổ thu to ${values['sales-to']}, ${sales.length} pages, ${lines.length} lines, ${new Set(lines.map((l) => l.phone)).size} customers, ${lines.filter((l) => l.bill).length} hóa đơn`);
console.log(`sales-history.sql: ${history.length} day totals, ${history[0].date} to ${history.at(-1)!.date}`);
