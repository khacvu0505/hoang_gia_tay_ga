// "Cần chú ý": the few things that matter. A press goes there, or opens the list when there are several.
import type { ReactNode } from 'react';
import { go } from '../App';
import { IcBook, IcClock, IcShop } from '../shell/icons';
import { Arrow, type Shown } from './ItemsWindow';
import type { Todo } from './todos';

const ICON: Record<Todo['icon'], ReactNode> = { book: <IcBook />, clock: <IcClock />, shop: <IcShop /> };

/** `empty`: what to say when there is no line. */
export function TodoList({ todos, empty, onShow }: { todos: Todo[]; empty: string; onShow: (s: Shown) => void }) {
  return (
    <section className="hg-card ov-todo">
      <h2 className="hg-h">Cần chú ý</h2>
      {todos.length === 0 && <p className="hg-lb">{empty}</p>}
      <ul>
        {todos.map((t) => (
          <li key={t.key}>
            <button type="button" className="hg-b" onClick={() => (t.to ? go(t.to.page, t.to.query) : onShow(t))}>
              <span className="ic">{ICON[t.icon]}</span>
              <span>
                <b>{t.title}</b>
                <small>{t.detail}</small>
              </span>
              <Arrow />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
