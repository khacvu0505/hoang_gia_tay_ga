// How long this person has been waiting, for the 0.3 s in which nothing shows (waiting.css reads --waited).
import { type CSSProperties, useEffect, useState } from 'react';

let open = 0; // frames on the screen now
let closed = -Infinity; // when the last one went away
let since = 0;

/** Login, the code of a page and its numbers come one after the other, each with a frame of its own. For the person it is one wait: the clock goes on. */
export function waited(now: number): number {
  if (open === 0 && now - closed > 100) since = now;
  return Math.round(now - since);
}
/** Called when a frame is on the screen; what it returns, when it goes away. */
export function frameOpened(): (now: number) => void {
  open++;
  return (now) => {
    open--;
    closed = now;
  };
}
const styleOf = (ms: number) => ({ '--waited': `${ms}ms` }) as CSSProperties;
/** For what is inside a page that has just opened: its grey rows go on where the frame stopped. */
export const useWaited = () => styleOf(useState(() => waited(performance.now()))[0]);
/** For a frame. */
export function useClock(): CSSProperties {
  const clock = useWaited();
  useEffect(() => {
    const shut = frameOpened();
    return () => shut(performance.now());
  }, []);
  return clock;
}
