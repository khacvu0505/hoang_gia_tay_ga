// Screen sizes in one place. The same numbers stand in look/look.css.
import { useCallback, useSyncExternalStore } from 'react';

/** From here on the menu is a column on the left. Below: a sheet, a top bar and a bottom bar (phones, and tablets held upright). */
export const MENU_COLUMN = '(min-width: 1024px)';
/** Two lists beside each other with room for name, branch and more on one line. */
export const ROOMY = '(min-width: 1360px)';
/** Fingers, not a mouse: boxes and buttons are 44 px high. */
export const TOUCH = '(max-width: 767px), (pointer: coarse)';

export function useMedia(query: string): boolean {
  const on = useCallback(
    (changed: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', changed);
      return () => m.removeEventListener('change', changed);
    },
    [query],
  );
  return useSyncExternalStore(on, () => window.matchMedia(query).matches);
}

/** Touching a date box opens a calendar to pick from. The keyboard would only cover it. A time (TimeBox) can still be typed. */
export function noKeyboard(): void {
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!window.matchMedia(TOUCH).matches) return;
      const box = (e.target as Element).closest?.('.ant-picker:not(.hg-time)');
      box?.querySelectorAll('input').forEach((i) => i.setAttribute('inputmode', 'none'));
    },
    true,
  );
}
