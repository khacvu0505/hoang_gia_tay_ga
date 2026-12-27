// The list: one row for each branch, a press folds its people open, a press on a person opens the pay of that person.
// All columns only fit a wide screen. Narrower: days as words under the name. Narrower still: everything but the pay in words.
import { type ReactNode, useState } from 'react';
import { Empty, Table, type TableColumnType } from 'antd';
import { DownOutlined, RightOutlined } from '@ant-design/icons';
import { vnNumber } from '../dashboard/month';
import { useMedia } from '../look/screen';
import { fold } from '../text';
import { offNotes, overtimeOf, type PayBook, type PayRow, vnd } from './pay';
import { usePhone } from './PayWindow';
import { jobOf } from './scope';
import { type BranchRows, byBranch, netOf, type Sums } from './sums';

type Item = { key: string; branch?: BranchRows; person?: PayRow; children?: Item[] };
/** What stands in a column, for a branch and for a person. */
type Field = { title: string; days?: boolean; /** In a sentence: "nghỉ 1". */ word: string; minus?: boolean; sum: (s: Sums) => number; of: (r: PayRow) => number };
const FIELDS: Field[] = [
  { title: 'Lương tháng', word: 'lương', sum: (s) => s.total, of: (r) => r.pay!.total },
  { title: 'Nghỉ', word: 'nghỉ', days: true, sum: (s) => s.off, of: (r) => r.pay!.off ?? 0 },
  { title: 'Làm thêm', word: 'làm thêm', days: true, sum: (s) => s.overtime, of: overtimeOf },
  { title: 'Trễ', word: 'trễ', days: true, sum: (s) => s.late, of: (r) => r.pay!.late },
  { title: 'Thưởng', word: 'thưởng', sum: (s) => s.bonus, of: (r) => r.line!.bonus },
  { title: 'Tạm ứng', word: 'tạm ứng', minus: true, sum: (s) => s.advance, of: (r) => r.line!.advance },
  { title: 'BHXH', word: 'BHXH', minus: true, sum: (s) => s.insurance, of: (r) => r.line!.insurance },
  { title: 'Chuyển khoản', word: 'chuyển khoản', minus: true, sum: (s) => s.transfer, of: (r) => r.line!.transfer },
];
const numberOf = (f: Field, t: Item) => (t.branch ? f.sum(t.branch.sums) : t.person!.pay ? f.of(t.person!) : 0);
/** A typed 0 days off is shown: somebody said so. */
const zero = (f: Field, t: Item) => f.title === 'Nghỉ' && t.person?.line?.off === 0;
const inColumn = (f: Field, t: Item) => { const n = numberOf(f, t); return n || zero(f, t) ? (f.days ? n.toLocaleString('vi-VN') : vnd(f.minus ? -n : n)) : ''; };
/** `fields` as parts of a sentence. What makes the pay differ ("trừ thêm 2 ngày") is always said here: in the column it would push the others together. */
const inWords = (fields: Field[], t: Item, rule: PayBook['rule']) => FIELDS.flatMap((f) => {
  const n = numberOf(f, t);
  return [
    ...(fields.includes(f) && (n || zero(f, t)) ? [`${f.word} ${f.days ? n.toLocaleString('vi-VN') : vnd(n)}`] : []),
    ...(f.title === 'Nghỉ' && t.person ? offNotes(t.person, rule) : []),
  ];
});

/** The arrow is in the button with the name of the branch. */
const NoIcon = () => null;

export function PayTable({ rows, book, find, street, alone, onOpen }: { /** Of the brand or branch that is chosen. */ rows: PayRow[]; book: PayBook; find: string; street: (r: PayRow) => string; /** One branch is chosen: it is open. */ alone: boolean; onOpen: (staffId: number) => void }) {
  const [all, money, phone] = [useMedia('(min-width: 1440px)'), useMedia('(min-width: 1280px)'), usePhone()];
  const words = fold(find.trim());
  // Branches start closed, and open when they hold what somebody looks for. What was pressed is kept for each of these on its own.
  const mode = alone ? 'alone' : words;
  const [pressed, setPressed] = useState<Record<string, string[]>>({});
  const flip = (key: string) => setPressed((p) => ({ ...p, [mode]: p[mode]?.includes(key) ? p[mode].filter((k) => k !== key) : [...(p[mode] ?? []), key] }));
  const isOpen = (key: string) => (mode !== '') !== !!pressed[mode]?.includes(key);

  const names = book.rows.map((r) => r.name);
  const twins = new Set(names.filter((n, i) => names.indexOf(n) !== i));
  const items = byBranch(rows).flatMap((branch): Item[] => {
    const found = branch.rows.filter((r) => fold(`${r.code} ${r.name}`).includes(words));
    return found.length ? [{ key: `b${branch.id}`, branch, children: found.map((person) => ({ key: String(person.staffId), person })) }] : [];
  });
  // A column nobody has anything in stays away.
  const total = FIELDS.filter((f, i) => i === 0 || f.title === 'Tạm ứng' || rows.some((r) => r.pay && f.of(r) !== 0));
  const columns = all ? total : money ? total.filter((f) => !f.days) : [];
  const under = total.filter((f) => !columns.includes(f));

  const name = (t: Item): ReactNode => {
    if (!t.branch) return <button type="button" className="hg-b hg-name" title="Xem và sửa lương" onClick={(e) => { e.stopPropagation(); onOpen(t.person!.staffId); }}>{t.person!.name}</button>;
    const open = isOpen(t.key);
    return <button type="button" className="hg-b branch" aria-expanded={open} onClick={(e) => { e.stopPropagation(); flip(t.key); }}>{open ? <DownOutlined /> : <RightOutlined />}<b>{street(t.branch.rows[0])}</b></button>;
  };
  /** Beside the name, on a phone at the start of the line below it. */
  const about = ({ branch, person: p }: Item): string[] => (branch
    ? [`${branch.rows.length} người`, branch.sums.unknown > 0 && `${branch.sums.unknown} chưa tính`]
    : [twins.has(p!.name) && p!.code, p!.line && jobOf(p!.line.title)]).filter((x) => !!x) as string[];
  const says = (t: Item) => {
    // Under a branch on a narrow screen only the advances: eight sums in a sentence are not read.
    const fields = t.branch && !money ? FIELDS.filter((f) => f.title === 'Tạm ứng') : under;
    const text = [...(phone ? about(t) : []), ...(t.branch || t.person!.pay ? inWords(fields, t, book.rule) : [])].join(', ');
    return text && <div className="hg-lb says">{text[0].toUpperCase() + text.slice(1)}</div>;
  };
  const net = (t: Item) => {
    const n = t.branch ? (t.branch.sums.people > t.branch.sums.unknown ? t.branch.sums.net : null) : netOf(t.person!);
    if (n !== null) return <b className="hg-n" style={n < 0 ? { color: 'var(--down)' } : undefined}>{vnd(n)}</b>;
    return <span className="hg-lb">{(t.branch ? t.branch.sums.people : t.person!.pay) ? 'chưa có chấm công' : 'chưa có lương'}</span>;
  };
  const by = (of: (t: Item) => number) => (a: Item, b: Item) => of(a) - of(b);
  const label = (t: Item) => fold(t.branch ? street(t.branch.rows[0]) : t.person!.name);
  const table: TableColumnType<Item>[] = phone
    ? [{ key: 'who', render: (_, t) => <div className="line">{name(t)}{net(t)}{says(t)}</div> }]
    : [
        { title: 'Chi nhánh', key: 'who', sorter: (a, b) => label(a).localeCompare(label(b)), render: (_, t) => <>{name(t)} <span className="hg-lb about">{about(t).join(', ')}</span>{says(t)}</> },
        ...columns.map((f): TableColumnType<Item> => ({
          title: f.title, key: f.title, align: 'right', sorter: by((t) => numberOf(f, t)),
          render: (_, t) => inColumn(f, t),
        })),
        { title: 'Thực nhận', key: 'net', align: 'right', sorter: by((t) => (t.branch ? t.branch.sums.net : (netOf(t.person!) ?? -1e12))), render: (_, t) => net(t) },
      ];
  return (
    <Table<Item>
      size="small"
      className="hg-paylist"
      showHeader={!phone}
      dataSource={items}
      columns={table}
      pagination={false}
      indentSize={0}
      expandable={{ expandedRowKeys: items.filter((t) => isOpen(t.key)).map((t) => t.key) }}
      components={{ ExpandIcon: NoIcon }}
      rowClassName={(t) => (t.branch ? (isOpen(t.key) ? 'of-branch open' : 'of-branch') : 'of-person')}
      onRow={(t) => ({ onClick: () => { if (window.getSelection()?.toString()) return; /* marking a number to copy it is not a press */ if (t.branch) flip(t.key); else onOpen(t.person!.staffId); } })}
      locale={{ emptyText: <Empty description={find ? 'Không tìm thấy ai.' : 'Không có nhân viên nào trong tháng này.'} /> }}
    />
  );
}

export const countText = (rows: PayRow[], alone: boolean) => `${alone ? '' : `${vnNumber(new Set(rows.map((r) => r.branchId)).size)} chi nhánh, `}${vnNumber(rows.length)} người`;
