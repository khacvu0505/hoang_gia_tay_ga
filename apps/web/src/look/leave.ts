// From grey to real without a blink: the grey blocks stay on top of the real ones for a moment and melt away.
// The real page stands under them at once, in full, so the cards do not go out and come in again. Plan: plans/2026-12-27-loading-states.md
import { useLayoutEffect, useRef } from 'react';
import { still } from './motion';

const MELT = 380; // ms
const FULL = { duration: MELT, easing: 'cubic-bezier(.4, 0, .2, 1)' };

/** What was waiting stood there already: it must not rise like something new. */
const stay = (from: Element | null) => {
  const block = from?.closest<HTMLElement>('.hg-page > *');
  if (block) block.dataset.stay = '';
};

/** Lays `copy` over the place where the original was, and lets it melt. */
function melt(copy: HTMLElement, box: DOMRect, host: Element) {
  const over = document.createElement('div');
  over.className = 'hg-melt';
  over.setAttribute('aria-hidden', 'true');
  over.inert = true;
  // Not further than the screen: a frame longer than the page would make a scrollbar for a moment.
  Object.assign(over.style, { left: '0px', top: '0px', width: `${box.width}px`, height: `${Math.min(box.height, Math.max(0, window.innerHeight - box.top))}px` });
  over.append(copy);
  host.append(over);
  const at = over.getBoundingClientRect(); // wherever the host counts from
  Object.assign(over.style, { left: `${box.left - at.left}px`, top: `${box.top - at.top}px` });
  over.animate([{ opacity: 1 }, { opacity: 0 }], { ...FULL, fill: 'forwards' }).onfinish = () => over.remove();
}

/** `ms`: how long it was there. Runs while the node is still on the page; the rest right after React is done, before anything is painted. */
function leave(node: HTMLElement, ms: number) {
  const host = node.parentElement;
  if (!host || host.closest('.hg-wait, .hg-frame, .hg-melt')) return; // the frame around it does it
  const part = !node.matches('.hg-wait, .hg-frame');
  const seen = Number(getComputedStyle(node.querySelector('.hg-frame') ?? node).opacity) > 0.05;
  const waited = parseFloat(getComputedStyle(node).getPropertyValue('--waited')) || 0;
  const box = node.getBoundingClientRect();
  const copy = seen && !still() ? (node.cloneNode(true) as HTMLElement) : null;
  queueMicrotask(() => {
    if (node.isConnected || !host.isConnected || host.querySelector(':scope > .hg-wait')) return; // still there, gone with all around it, or the next frame took over
    const page = host.closest<HTMLElement>('.hg-page') ?? host.querySelector<HTMLElement>(':scope > .hg-page');
    if (part && host !== page) stay(host);
    else if (page && (part || copy)) page.dataset.stay = '';
    if (!copy) return;
    // The light goes on where it was.
    for (const e of [copy, ...copy.querySelectorAll<HTMLElement>('[style*="--waited"]')]) e.style.setProperty('--waited', `${Math.round(waited + ms)}ms`);
    melt(copy, box, host);
  });
}

/** For the root of something grey. */
export function useLeave<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  useLayoutEffect(() => {
    const [node, t0] = [ref.current!, performance.now()];
    return () => leave(node, performance.now() - t0);
  }, []);
  return ref;
}

const SPINS = 'ant-spin-spinning';
/** Tables of antd draw their own grey rows (waiting.css). When these make room for the real ones, the same happens there. Once for the whole app. */
export function watchTables() {
  const since = new WeakMap<Element, number>(); // a table body → since when it waits
  const eye = new MutationObserver((changes) => {
    const now = performance.now();
    const begins = (root: Element) => {
      for (const row of root.querySelectorAll('.ant-table-placeholder')) if (row.closest(`.${SPINS}`)) since.set(row.parentElement!, now);
    };
    // antd takes its spinner away now with the rows, now one picture later.
    const stopped = changes.filter((c) => c.type === 'attributes' && c.oldValue?.includes(SPINS)).map((c) => c.target as HTMLElement).filter((e) => !e.classList.contains(SPINS));
    for (const c of changes) {
      if (c.type === 'attributes') {
        const e = c.target as HTMLElement;
        if (e.classList.contains(SPINS) && !c.oldValue?.includes(SPINS)) begins(e);
        continue;
      }
      for (const n of c.addedNodes) if (n instanceof HTMLElement) begins(n);
      const body = c.target as HTMLElement;
      if (!body.isConnected || ![...c.removedNodes].some((n) => n instanceof HTMLElement && n.matches('.ant-table-placeholder'))) continue;
      if (!body.closest(`.${SPINS}`) && !stopped.some((e) => e.contains(body))) continue; // it was an empty table, not a waiting one
      rowsCame(body, now - (since.get(body) ?? now));
    }
  });
  eye.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  return () => eye.disconnect();
}

function rowsCame(body: HTMLElement, ms: number) {
  stay(body);
  if (still()) return;
  body.animate([{ opacity: 0 }, { opacity: 1 }], FULL);
  const host = body.closest('.ant-table-wrapper');
  if (!host || ms < 350) return; // nothing grey was seen yet
  const rows = document.createElement('div');
  rows.className = 'hg-ghost';
  rows.style.cssText = '--n: 8; --waited: 2000ms';
  const at = body.getBoundingClientRect();
  melt(rows, new DOMRect(at.left, at.top, at.width, 296), host);
}
