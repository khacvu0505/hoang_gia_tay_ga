// Which day is compared with which: every day of a period next to the same day of the period before. Days are 'YYYY-MM-DD'.

export const PERIODS = ['days3', 'days7', 'month', 'quarter', 'year'] as const;
export type PeriodKey = (typeof PERIODS)[number];
/** `before`: null when the earlier period has no such day (31/12 against November, 29/02 against last year). */
export type Pair = { date: string; before: string | null };
export type Period = { key: PeriodKey; pairs: Pair[] };
/** One pair of columns in the chart: some days of this period next to the same days of the one before. */
export type Bar = { from: string; to: string; beforeFrom: string; beforeTo: string };

const DAY = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const add = (date: string, n: number) => ymd(Date.parse(date) + n * DAY);
/** The 1st of the month `n` months from the month of `date`. */
export const monthStart = (date: string, n = 0) => ymd(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1 + n, 1));

export const isDay = (s: unknown): s is string => typeof s === 'string' && /^20\d\d-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && add(s, 0) === s;

/** null: 29/02 has no such day. */
export const sameDayLastYear = (date: string): string | null => {
  const same = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
  return isDay(same) ? same : null;
};

/** The periods that end on `date`, that day included. Each is compared with as many days, so 01–22/12 stands next to 01–22/11. */
export function periodsTo(date: string): Period[] {
  const from = (start: string, before: (d: string, i: number) => string | null): Pair[] => {
    const pairs: Pair[] = [];
    for (let d = start; d <= date; d = add(d, 1)) pairs.push({ date: d, before: before(d, pairs.length) });
    return pairs;
  };
  const last = (n: number) => from(add(date, 1 - n), (d) => add(d, -n));
  /** Day number i of this month or quarter next to day number i of the one before. */
  const sinceStart = (start: string, startBefore: string) =>
    from(start, (_, i) => {
      const d = add(startBefore, i);
      return d < start ? d : null;
    });
  const quarter = monthStart(date, -((Number(date.slice(5, 7)) - 1) % 3));
  return [
    { key: 'days3', pairs: last(3) },
    { key: 'days7', pairs: last(7) },
    { key: 'month', pairs: sinceStart(monthStart(date), monthStart(date, -1)) },
    { key: 'quarter', pairs: sinceStart(quarter, monthStart(quarter, -3)) },
    {
      key: 'year',
      pairs: from(`${date.slice(0, 4)}-01-01`, sameDayLastYear),
    },
  ];
}

/**
 * The columns of the chart and, for every pair, the number of its column. Per day for 3 and 7 days, per month for the quarter and the year.
 * The month goes per 7 days: 22/12 is a Tuesday and 22/11 a Sunday, so single days would only show weekends. Days without a day before have no column (-1).
 */
export function barsOf({ key, pairs }: Period): { bars: Bar[]; barOfPair: number[] } {
  const name = (date: string) => (key === 'quarter' || key === 'year' ? date.slice(0, 7) : key === 'month' ? String(Math.floor((Number(date.slice(8)) - 1) / 7)) : date);
  const bars: Bar[] = [];
  let last = '';
  const barOfPair = pairs.map(({ date, before }) => {
    if (!before) return -1;
    if (name(date) !== last) {
      last = name(date);
      bars.push({ from: date, to: date, beforeFrom: before, beforeTo: before });
    } else Object.assign(bars.at(-1)!, { to: date, beforeTo: before });
    return bars.length - 1;
  });
  return { bars, barOfPair };
}
