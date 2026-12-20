import { describe, expect, it } from 'vitest';
import { DEFAULT_KPI_KEYS } from './kpis';
import { cleanLayout, LAYOUT_KEY, loadLayout, move, moveTo, saveLayout, toggle } from './kpiLayout';

const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('kpi layout', () => {
  it('cleans junk: unknown, duplicate, non-string keys; empty → default', () => {
    expect(cleanLayout(['late', 'nope', 'late', 5, 'absent'])).toEqual(['late', 'absent']);
    expect(cleanLayout([])).toEqual(DEFAULT_KPI_KEYS);
    expect(cleanLayout('late')).toEqual(DEFAULT_KPI_KEYS);
  });

  it('loads the default when nothing or broken JSON is stored', () => {
    expect(loadLayout(mem())).toEqual(DEFAULT_KPI_KEYS);
    expect(loadLayout(mem({ [LAYOUT_KEY]: '{oops' }))).toEqual(DEFAULT_KPI_KEYS);
  });

  it('saves a clean copy and loads it back', () => {
    const s = mem();
    expect(saveLayout(['openErrors', 'late', 'bad'], s)).toEqual(['openErrors', 'late']);
    expect(loadLayout(s)).toEqual(['openErrors', 'late']);
  });

  it('a storage that throws does not break saving', () => {
    expect(saveLayout(['late'], { setItem: () => { throw new Error('full'); } })).toEqual(['late']);
  });

  it('moves up and down, ignores the ends', () => {
    expect(move(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(move(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(move(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
  });

  it('drag: moves a card to another card\'s place, shifting the rest', () => {
    const k = ['a', 'b', 'c', 'd'];
    expect(moveTo(k, 'd', 'a')).toEqual(['d', 'a', 'b', 'c']); // to the top
    expect(moveTo(k, 'a', 'c')).toEqual(['b', 'c', 'a', 'd']); // down
    expect(moveTo(k, 'b', 'b')).toBe(k); // dropped on itself
    expect(moveTo(k, 'x', 'a')).toBe(k); // unknown
    expect(k).toEqual(['a', 'b', 'c', 'd']); // input untouched
  });

  it('toggles; keeps at least one card; ignores unknown keys', () => {
    expect(toggle(['late', 'absent'], 'late')).toEqual(['absent']);
    expect(toggle(['late'], 'late')).toEqual(['late']);
    expect(toggle(['late'], 'openErrors')).toEqual(['late', 'openErrors']);
    expect(toggle(['late'], 'nope')).toEqual(['late']);
  });
});
