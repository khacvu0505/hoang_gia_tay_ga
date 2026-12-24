// Up or down against the period before: one rule for everything the API writes (Trợ lý AI, the Zalo message).

/** `total` = every day; `now` and `before` = only the days with a sổ thu in both periods. */
export type Side = { days: number; matched: number; total: number; now: number; before: number };

/** Same rule as "So với kỳ trước" on the web (apps/web/src/sales/compare.ts): less than half of the days in both periods = no percentage. */
const ENOUGH = 0.5;

export const addSides = (list: Side[]): Side =>
  list.reduce((a, b) => ({ days: a.days + b.days, matched: a.matched + b.matched, total: a.total + b.total, now: a.now + b.now, before: a.before + b.before }), { days: 0, matched: 0, total: 0, now: 0, before: 0 });

/** 0.05 = 5% more; null = too little to compare. */
export const changeOf = (s: Side) => (s.days > 0 && s.matched >= s.days * ENOUGH && s.before > 0 ? s.now / s.before - 1 : null);
