// How many answers about attendance rows wait for someone, shown next to "Nhập chấm công" in the menu.
import { useEffect, useState } from 'react';
import { api } from './api';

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

/** Lines waiting on Duyệt sổ thu. `any` = false: no photo was read yet, so the menu does not show the page. */
export function useLedgerCount(): { todo: number; any: boolean } {
  const [c, setC] = useState({ todo: 0, any: false });
  useEffect(() => {
    const load = () =>
      api<{ todo: number; any: boolean }>('/ledger/count')
        .then((x) => setC({ todo: x.todo ?? 0, any: x.any === true }))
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
