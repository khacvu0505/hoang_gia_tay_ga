// Asks before a page with unsaved answers is left: by the menu, a link, Back, a reload or closing the tab.
import { useEffect } from 'react';
import { App } from 'antd';

type Ask = (leave: () => void) => void;
let held: Ask | null = null;

/** For App: true = the page stays for now; `leave` runs when the person says so. */
export function askFirst(leave: () => void): boolean {
  if (!held) return false;
  held(() => {
    held = null;
    leave();
  });
  return true;
}

/** While `dirty`, leaving asks first. Gives back the same question for buttons of the page itself. */
export function useAskBeforeLeaving(dirty: boolean, what: string): Ask {
  const { modal } = App.useApp();
  const ask: Ask = (leave) => {
    if (!dirty) return leave();
    modal.confirm({ title: 'Bỏ phần đang nhập?', content: what, okText: 'Bỏ', okButtonProps: { danger: true }, cancelText: 'Ở lại', onOk: leave });
  };
  useEffect(() => {
    if (!dirty) return;
    held = ask;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => {
      held = null;
      window.removeEventListener('beforeunload', stay);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ask` only changes with these
  }, [dirty, what, modal]);
  return ask;
}
