// The window in the middle behind a number of Tổng quan: the whole list, a line opens what it is about.
import type { ReactNode } from 'react';
import { Modal } from 'antd';
import { go } from '../App';
import { StaffLink } from '../search/staffLink';
import type { TodoItem } from './todos';

/** Nothing is typed in the windows of Tổng quan, so a click beside them closes them (elsewhere it does not, see theme.tsx). */
export const ONLY_LOOK = { closable: true };

export type Shown = { title: string; about?: string; items: TodoItem[]; foot?: ReactNode };

export function ItemsWindow({ shown, onClose }: { shown: Shown | null; onClose: () => void }) {
  return (
    <Modal open={shown !== null} title={shown?.title} footer={shown?.foot ?? null} onCancel={onClose} mask={ONLY_LOOK} width={560} destroyOnHidden>
      {shown?.about && <p className="hg-lb">{shown.about}</p>}
      <ul className="ov-items">{shown?.items.map((i) => <Item key={i.key} item={i} />)}</ul>
    </Modal>
  );
}

function Item({ item: { name, sub, value, valueSub, to, staffId } }: { item: TodoItem }) {
  const words = (
    <>
      <span>
        {staffId === undefined ? <b>{name}</b> : <StaffLink id={staffId}>{name}</StaffLink>}
        {sub && <small>{sub}</small>}
      </span>
      {value && (
        <span className="r">
          <b className="hg-n">{value}</b>
          {valueSub && <small>{valueSub}</small>}
        </span>
      )}
    </>
  );
  return <li>{to ? <button type="button" className="hg-b ov-item" onClick={() => go(to.page, to.query)}>{words}<Arrow /></button> : <div className="ov-item">{words}</div>}</li>;
}

export const Arrow = () => (
  <svg className="ov-go" viewBox="0 0 14 14" aria-hidden>
    <path d="M5 2l5 5-5 5" />
  </svg>
);
