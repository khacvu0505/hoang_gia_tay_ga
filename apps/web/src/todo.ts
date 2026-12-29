// How many answers about attendance rows wait for someone, shown next to "Nhập chấm công" in the menu.
import { useEffect, useState } from 'react';
import { api } from './api';
import type { Health } from './ledger/health';

const EVENT = 'hg:todo';
/** Call after anything that can add or settle waiting rows. */
export const todoChanged = () => window.dispatchEvent(new Event(EVENT));

export function useTodoCount(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const load = () =>
      api<{ answers?: number }>('/errors/counts')
        .then((c) => setN(c.answers ?? 0))
        .catch(() => setN(0)); // the menu just shows no number
    void load();
    window.addEventListener(EVENT, load);
    return () => window.removeEventListener(EVENT, load);
  }, []);
  return n;
}

const LEDGER_EVENT = 'hg:ledger';
/** Call after a line of the sổ thu, or a hóa đơn, was settled. */
export const ledgerChanged = () => window.dispatchEvent(new Event(LEDGER_EVENT));

/** Do photos come in and get read by themselves? null = not known (yet): then nothing is said. */
export function usePhotoHealth(): Health | null {
  const [h, setH] = useState<Health | null>(null);
  useEffect(() => {
    const load = () => api<Health>('/telegram/health').then(setH, () => {});
    void load();
    window.addEventListener(LEDGER_EVENT, load);
    return () => window.removeEventListener(LEDGER_EVENT, load);
  }, []);
  return h;
}

const HAD_PHOTOS = 'hg.ledger'; // the last answer: the menu starts with it, so its lines do not move when the answer comes
/** Sổ thu pages (not lines) waiting on Duyệt sổ thu. `any` = false: no photo was read yet, so the menu does not show the page. */
export function useLedgerCount(): { todo: number; any: boolean } {
  const [c, setC] = useState(() => ({ todo: 0, any: localStorage.getItem(HAD_PHOTOS) === '1' }));
  useEffect(() => {
    const load = () =>
      api<{ todo: number; any: boolean }>('/ledger/count')
        .then((x) => {
          setC({ todo: x.todo ?? 0, any: x.any === true });
          localStorage.setItem(HAD_PHOTOS, x.any === true ? '1' : '0');
        })
        .catch(() => {}); // keep the last answer: the menu item must not come and go with the network
    void load();
    // Photos are read in the background on the server, also at night: ask again on every page change and on coming back to the tab.
    const back = () => document.visibilityState === 'visible' && void load();
    window.addEventListener(LEDGER_EVENT, load);
    window.addEventListener('hashchange', load);
    document.addEventListener('visibilitychange', back);
    return () => {
      window.removeEventListener(LEDGER_EVENT, load);
      window.removeEventListener('hashchange', load);
      document.removeEventListener('visibilitychange', back);
    };
  }, []);
  return c;
}
