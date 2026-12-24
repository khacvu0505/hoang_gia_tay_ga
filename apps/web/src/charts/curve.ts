// The smooth line of the app and the picture around it. Pure numbers, no drawing.
type Point = [x: number, y: number];

const n1 = (v: number) => v.toFixed(1);

/** Monotone cubic: between two days the line never goes above or below them, so it shows no money that was not there. */
export function curve(p: Point[]): string {
  if (p.length === 0) return '';
  if (p.length === 1) return `M${n1(p[0][0])} ${n1(p[0][1])}h.01`;
  const last = p.length - 1;
  const slope = p.slice(1).map(([x, y], i) => (y - p[i][1]) / (x - p[i][0]));
  const m = p.map((_, i) => (i === 0 ? slope[0] : i === last ? slope[last - 1] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  return p
    .map(([x, y], i) => {
      if (i === 0) return `M${n1(x)} ${n1(y)}`;
      const [px, py] = p[i - 1];
      const h = (x - px) / 3;
      return `C${[px + h, py + m[i - 1] * h, x - h, y - m[i] * h, x, y].map(n1).join(' ')}`;
    })
    .join('');
}

/** A day without a number breaks the line: one list of points per unbroken part. */
export function parts(values: (number | null)[], x: (i: number) => number, y: (v: number) => number): Point[][] {
  const out: Point[][] = [];
  values.forEach((v, i) => {
    if (v === null) return;
    if (i === 0 || values[i - 1] === null) out.push([]);
    out.at(-1)!.push([x(i), y(v)]);
  });
  return out;
}

/** The bottom of the picture: a round number under the lowest day, so the ups and downs can be seen. It must be written on the picture. */
export function floorOf(values: number[]): number {
  if (values.length === 0) return 0;
  const min = Math.min(...values);
  const spread = Math.max(...values) - min || min;
  if (spread <= 0) return 0;
  const step = 10 ** Math.floor(Math.log10(spread));
  return Math.max(0, Math.floor((min - spread * 0.5) / step) * step);
}

/** Steps for the lines of a chart that starts at 0: 3 or 4 of them, round numbers. */
export function niceStep(max: number): number {
  const p = 10 ** Math.floor(Math.log10(max / 3));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => max / s <= 4) ?? 10 * p;
}

/** Days written under the month: 1, 5, 10, … and always the newest one; a number too close to it is left out. */
export const dayMarks = (days: number, last: number) => [0, 4, 9, 14, 19, 24, days - 1].filter((i) => i === last || Math.abs(i - last) > 2).concat(last).filter((i, n, all) => all.indexOf(i) === n).sort((a, b) => a - b);
