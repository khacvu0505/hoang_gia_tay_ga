// Which statistic cards to show, and in what order. Saved per browser (localStorage) until login exists;
// then the same shape can move to the database per account.
import { DEFAULT_KPI_KEYS, KPIS } from './kpis';

export const LAYOUT_KEY = 'hg.dashboard.kpis.v1';
const KNOWN = new Set(KPIS.map((k) => k.key));

/** Keeps only known, unique keys. Empty or broken input → the default cards. */
export function cleanLayout(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_KPI_KEYS];
  const out: string[] = [];
  for (const k of raw) if (typeof k === 'string' && KNOWN.has(k) && !out.includes(k)) out.push(k);
  return out.length ? out : [...DEFAULT_KPI_KEYS];
}

export function loadLayout(storage: Pick<Storage, 'getItem'> = localStorage): string[] {
  try {
    const text = storage.getItem(LAYOUT_KEY);
    return text ? cleanLayout(JSON.parse(text)) : [...DEFAULT_KPI_KEYS];
  } catch {
    return [...DEFAULT_KPI_KEYS];
  }
}

export function saveLayout(keys: string[], storage: Pick<Storage, 'setItem'> = localStorage): string[] {
  const clean = cleanLayout(keys);
  try {
    storage.setItem(LAYOUT_KEY, JSON.stringify(clean));
  } catch {
    // Private mode or full storage: the layout still applies for this visit.
  }
  return clean;
}

/** Moves one key up (-1) or down (+1). Out of range → unchanged. */
export function move(keys: string[], key: string, dir: -1 | 1): string[] {
  const i = keys.indexOf(key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= keys.length) return keys;
  const next = [...keys];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Drag and drop: puts `key` where `overKey` is now, shifting the cards in between. Unknown keys → no change. */
export function moveTo(keys: string[], key: string, overKey: string): string[] {
  const from = keys.indexOf(key);
  const to = keys.indexOf(overKey);
  if (from < 0 || to < 0 || from === to) return keys;
  const next = [...keys];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Shows or hides a card. The last shown card cannot be hidden. Shown cards are added at the end. */
export function toggle(keys: string[], key: string): string[] {
  if (keys.includes(key)) return keys.length > 1 ? keys.filter((k) => k !== key) : keys;
  return KNOWN.has(key) ? [...keys, key] : keys;
}
