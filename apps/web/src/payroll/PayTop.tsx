// The box on top: what is left to pay and how it comes about, then what to do next.
import type { ReactNode } from 'react';
import { monthLabel } from '../dashboard/month';
import { type Do, NextStep } from './NextStep';
import { type PayBook, vnd } from './pay';
import { ALL, type Scope } from './scope';
import type { Sums } from './sums';

export function PayTop({ book, scope, sums, busy, on }: { book: PayBook; scope: Scope; /** Of `scope`. What to do next is always about the whole company, as closing is. */ sums: Sums; busy: boolean; on: Do }) {
  const known = sums.people - sums.unknown;
  const facts: [string, number][] = [
    [`Tổng lương ${known} người`, sums.earned],
    ['Đã tạm ứng', -sums.advance],
    ...(sums.insurance ? [['BHXH', -sums.insurance] as [string, number]] : []),
    ...(sums.transfer ? [['Đã chuyển khoản', -sums.transfer] as [string, number]] : []),
  ];
  const state: ReactNode = book.closed ? 'Đã chốt' : book.over ? 'Chưa chốt' : 'Tháng chưa hết, đang tạm tính';
  return (
    <section className="hg-panel hg-paytop" aria-label="Lương của tháng">
      {known > 0 && (
        <div className="sums">
          <div>
            {/* The app does not know when the money was handed over, so a closed month does not say "còn". */}
            <p className="hg-lb">{book.closed ? 'Phải trả' : 'Còn phải trả'} tháng {monthLabel(book.month)}{scope !== ALL && `, ${scope.words}`} <span className="pill">{state}</span></p>
            <div className="hg-n hg-big" style={sums.net < 0 ? { color: 'var(--down)' } : undefined}>{vnd(sums.net)}<small>đ</small></div>
          </div>
          <dl>
            {facts.map(([label, n]) => <div key={label}><dt className="hg-lb">{label}</dt><dd className="hg-n">{vnd(n)}</dd></div>)}
          </dl>
        </div>
      )}
      {known > 0 && sums.unknown > 0 && <p className="hg-lb">Chưa gồm {sums.unknown} người chưa có chấm công.</p>}
      <NextStep book={book} busy={busy} on={on} company={scope !== ALL} />
    </section>
  );
}
