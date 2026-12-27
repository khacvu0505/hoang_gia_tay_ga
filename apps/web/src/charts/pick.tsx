// Pointing at a chart: mouse, touch and arrow keys all choose one column. Leaving it goes back to where it was.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type MouseEvent, type ReactNode } from 'react';

export function usePick({ count, home, at, onPick }: { count: number; home: number; at: (x: number, y: number) => number; onPick?: (i: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const clamp = (i: number) => Math.max(0, Math.min(count - 1, i));
  const find = (e: PointerEvent | MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return clamp(at(e.clientX - r.left, e.clientY - r.top));
  };
  useEffect(() => {
    // A touch has no "leave": a tap anywhere else closes it.
    const out = (e: globalThis.PointerEvent) => e.pointerType !== 'mouse' && !svg.current?.contains(e.target as Node) && setHover(null);
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, []);
  const now = hover === null ? null : clamp(hover);
  return {
    hover: now,
    shown: now ?? home,
    bind: {
      ref: svg,
      tabIndex: 0,
      onPointerMove: (e: PointerEvent) => e.pointerType === 'mouse' && setHover(find(e)),
      onPointerLeave: (e: PointerEvent) => e.pointerType === 'mouse' && setHover(null),
      onClick: (e: MouseEvent) => {
        const i = find(e);
        setHover(i);
        onPick?.(i);
      },
      onKeyDown: (e: KeyboardEvent) => {
        const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        if (step) {
          e.preventDefault();
          setHover(clamp((now ?? home) + step));
        } else if (e.key === 'Enter' && now !== null) onPick?.(now);
        else if (e.key === 'Escape') setHover(null);
      },
      onBlur: () => setHover(null),
    },
  };
}

/** The information box runs on a rail above the columns, so it never covers them and never leaves the chart. */
export function RailBox({ x, y, width, line, children }: { x: number; y: number; width: number; line?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (el && (el.offsetWidth !== size.w || el.offsetHeight !== size.h)) setSize({ w: el.offsetWidth, h: el.offsetHeight });
  });
  const left = Math.max(0, Math.min(width - size.w, x - size.w / 2));
  return (
    <>
      <div className="hg-stem late" style={{ top: size.h, height: Math.max(0, y - size.h - 5), transform: `translateX(${x}px)` }} />
      <div ref={box} className={line ? 'hg-tip late one' : 'hg-tip late'} style={{ transform: `translateX(${left}px)` }}>
        {children}
      </div>
    </>
  );
}
