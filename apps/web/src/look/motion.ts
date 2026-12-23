// Numbers, lines and columns move from the old value to the new one in 350 ms. Everything is still when the device asks for less motion.
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';

export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Values = Record<string, (number | null)[]>;
const easeOut = (k: number) => 1 - (1 - k) ** 3;

/** Between two sets of numbers, 0..1. A number that was not there before, or is not there any more, does not travel. */
export function between<T extends Values>(from: T, to: T, k: number): T {
  if (k >= 1) return to;
  const out: Values = {};
  for (const key in to) {
    out[key] = to[key].map((v, i) => {
      const old = from[key]?.[i];
      return v === null || old === null || old === undefined ? v : old + (v - old) * easeOut(k);
    });
  }
  return out as T;
}

/** The values to draw now. The first ones are drawn at once: the entrance is done in CSS. */
export function useTween<T extends Values>(target: T, ms = 350): T {
  const shown = useRef(target);
  const goal = useRef(target);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const id = JSON.stringify(target);
  goal.current = target;
  useLayoutEffect(() => {
    const from = shown.current;
    const to = goal.current;
    if (from === to || still()) {
      shown.current = to;
      return redraw();
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, t - t0) / ms);
      shown.current = between(from, to, k);
      redraw();
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [id, ms]);
  // Another number of days: the first picture already needs a value for each of them.
  const fits = Object.keys(target).every((k) => shown.current[k]?.length === target[k].length);
  return fits ? shown.current : between(shown.current, target, 0);
}

/** 0 → 1 once, for the main number of a page when it opens. */
export function useCountUp(ms = 900): number {
  const [k, setK] = useState(() => (still() ? 1 : 0));
  useEffect(() => {
    if (still()) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const now = Math.min(1, Math.max(0, t - t0) / ms);
      setK(easeOut(now));
      if (now < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ms]);
  return k;
}

/** The width of an element, followed as it changes. 0 until it is on the page: draw nothing then. */
export function useWidth<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const seen = new ResizeObserver(() => setWidth(el.clientWidth));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return [ref, width] as const;
}
