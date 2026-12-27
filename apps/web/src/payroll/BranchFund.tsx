// "Quỹ lương theo chi nhánh": what each branch costs this month. One line on the page; a press opens a window with one card for each brand,
// a press on a card shows its branches as tiles. Always the whole company; a press on a tile shows the people of that branch.
import { type CSSProperties, Fragment, useState } from 'react';
import { Button } from 'antd';
import { DownOutlined, RightOutlined, UpOutlined } from '@ant-design/icons';
import { monthLabel } from '../dashboard/month';
import { BrandDot } from '../look/Look';
import { brandOf } from '../sales/sales';
import { addressOf } from '../text';
import { type Fund, fundOf, type PayBook, vnd } from './pay';
import { PayWindow } from './PayWindow';

const millions = (n: number) => (n / 1e6).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace('-', '−');
const sum = (l: Fund[], of: (f: Fund) => number) => l.reduce((a, f) => a + of(f), 0);

export function BranchFund({ book, names, chosen, onChoose }: { book: PayBook; /** By branch id. */ names: Map<number, string>; /** 0 = all. */ chosen: number; onChoose: (branchId: number) => void }) {
  const [open, setOpen] = useState(false);
  const { branches, total } = fundOf(book);
  if (branches.length < 2) return null;
  return (
    <section className="hg-card hg-fund">
      <button type="button" className="hg-b top" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <b>Quỹ lương theo chi nhánh</b>
        <span className="hg-lb">Bấm để xem từng chi nhánh</span>
        <b className="hg-n sum">{vnd(total)} đ</b>
        <RightOutlined />
      </button>
      {open && (
        <PayWindow
          fromTop
          width={920}
          err={null}
          busy={false}
          title={`Quỹ lương tháng ${monthLabel(book.month)}`}
          onClose={() => setOpen(false)}
          footer={chosen !== 0 && <Button size="large" onClick={() => { onChoose(0); setOpen(false); }}>Xem tất cả chi nhánh</Button>}
        >
          <div className="hg-fund-total hg-n">{vnd(total)} <small>đ</small></div>
          <p className="hg-lb" style={{ margin: '4px 0 18px' }}>Lương của {sum(branches, (b) => b.people)} người ở {branches.length} chi nhánh, tính trước khi trừ tạm ứng, BHXH và chuyển khoản.</p>
          <Brands branches={branches} names={names} chosen={chosen} onChoose={(id) => { onChoose(id); setOpen(false); }} />
        </PayWindow>
      )}
    </section>
  );
}

function Brands({ branches, names, chosen, onChoose }: { branches: Fund[]; names: Map<number, string>; chosen: number; onChoose: (branchId: number) => void }) {
  const brand = (id: number) => brandOf(names.get(id) ?? '');
  const brands = [...new Set([...names.values()].map(brandOf))]; // the order of the branch list, so each brand keeps its colour
  const groups = [...new Set(branches.map((b) => brand(b.id)))].sort((a, b) => brands.indexOf(a) - brands.indexOf(b)).map((name) => ({ name, list: branches.filter((b) => brand(b.id) === name) }));
  // The branch that is chosen on the page is there to see at once.
  const [shown, setShown] = useState<string | null>(() => (chosen ? brand(chosen) : null));
  // One scale for the whole company: the same colour is the same money in every brand.
  const [most, least] = [branches[0].fund, branches.at(-1)!.fund];
  const tint = (n: number) => (most === least ? 20 : Math.round(6 + (32 * (n - least)) / (most - least)));
  const tiles = (list: Fund[]) => (
    <div className="tiles">
      {list.map((b) => (
        <button type="button" className="hg-b" key={b.id} aria-pressed={b.id === chosen} aria-label={`${b.code}, ${vnd(b.fund)} đồng, ${b.people} người. Xem từng người`} title={`${vnd(b.fund)} đ`} style={{ '--tint': `${tint(b.fund)}%` } as CSSProperties} onClick={() => onChoose(b.id)}>
          <span className="who"><b>{b.code}</b><span>{b.people} người</span></span>
          <span className="hg-n">{millions(b.fund)} <small>tr</small></span>
          <span>{addressOf(names.get(b.id) ?? '')}</span>
          {b.unknown > 0 && <span>{b.unknown} người chưa tính</span>}
        </button>
      ))}
    </div>
  );
  const hint = <span className="hg-lb">Ô càng đậm là càng tốn. Bấm một ô để xem từng người.</span>;
  if (groups.length < 2) return <div className="hg-brands one">{hint}{tiles(branches)}</div>;
  return (
    <div className="hg-brands">
      {groups.map(({ name, list }) => {
        const on = name === shown;
        const unknown = sum(list, (b) => b.unknown);
        return (
          <Fragment key={name}>
            <button type="button" className="hg-b brand" aria-expanded={on} onClick={() => setShown(on ? null : name)}>
              <span className="name"><BrandDot brand={name} brands={brands} />{name || 'Khác'}{on ? <UpOutlined /> : <DownOutlined />}</span>
              <span className="hg-n">{vnd(sum(list, (b) => b.fund))}</span>
              <span className="hg-lb">{list.length} chi nhánh, {sum(list, (b) => b.people)} người{unknown > 0 && `, ${unknown} chưa tính`}</span>
            </button>
            {on && <div className="detail"><span className="head"><b>{name || 'Khác'}</b>{hint}</span>{tiles(list)}</div>}
          </Fragment>
        );
      })}
    </div>
  );
}
