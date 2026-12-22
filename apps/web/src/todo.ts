// How many attendance rows wait for someone, shown next to "Cần xử lý" in the menu.
import { useEffect, useState } from 'react';
import { api } from './api';

const EVENT = 'hg:todo';
/** Call after anything that can add or settle waiting rows. */
export const todoChanged = () => window.dispatchEvent(new Event(EVENT));

export function useTodoCount(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const load = () =>
      api<{ attendance?: number }>('/errors/counts')
        .then((c) => setN(c.attendance ?? 0))
        .catch(() => setN(0)); // the menu just shows no number
    void load();
    window.addEventListener(EVENT, load);
    return () => window.removeEventListener(EVENT, load);
  }, []);
  return n;
}
