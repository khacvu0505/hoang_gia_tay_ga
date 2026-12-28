// A message as the customer sees it in Zalo, drawn after the pictures in Zalo's own guide (zalo.solutions, "Tạo Mẫu tuỳ chỉnh", "Tạo Mẫu Voucher"). Always a made-up person.
import type { ReactNode } from 'react';
import { vnToday } from '../sales/pace';
import { dmy, plusDays } from './messages';
import { SAMPLE_PERSON, SAMPLES } from './samples';
import './zalo.css';

/** `day`: of the last repair, as text. */
export function ZaloCard({ template, day }: { template: string; day: string }) {
  const s = SAMPLES[template];
  if (!s) return <p className="hg-lb">Chưa có hình xem trước cho mẫu này.</p>;
  return (
    <div className="zl-msg">
      <img src="/hoanggia-logo.webp" alt="Hoàng Gia" />
      <b className="t">{s.title}</b>
      <p>{s.before} <b>{SAMPLE_PERSON.name}</b> {s.after}</p>
      {s.voucher ? (
        <div className="zl-vc">
          <div><strong>{s.voucher.title}</strong>{s.voucher.rule}<br />HSD: <b>{dmy(plusDays(vnToday(), 30))}</b></div>
          <svg viewBox="0 0 32 34" aria-hidden><path fill="#bcd6fb" d="M3 0h26a3 3 0 013 3v31l-5.300-4-5.300 4-5.400-4-5.300 4-5.400-4L0 34V3a3 3 0 013-3z" /><path stroke="#fff" strokeWidth="2.6" strokeLinecap="round" d="M10 21L22 9" /><circle cx="10.5" cy="10" r="2.6" fill="#fff" /><circle cx="21.5" cy="20" r="2.6" fill="#fff" /></svg>
        </div>
      ) : (
        <dl><dt>Xe</dt><dd>{SAMPLE_PERSON.bike}</dd><dt>{s.dayLabel}</dt><dd>{day}</dd><dt>Chi nhánh</dt><dd>{SAMPLE_PERSON.branch}</dd></dl>
      )}
      {s.buttons.map((b) => <div key={b} className="bt">{b}</div>)}
    </div>
  );
}

const Line = ({ children, w = 2 }: { children: ReactNode; w?: number }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>;

/** The whole screen of the phone around it. */
export function ZaloPhone({ template, hour, day }: { template: string; hour: number; day: string }) {
  return (
    <div className="zl-ph" role="img" aria-label="Màn hình Zalo của khách, ví dụ">
      <div className="top">
        <div className="sb">9:41</div>
        <div className="nm">
          <Line w={2.2}><path d="M14.500 4L7 12l7.500 8" /></Line>
          <div><b>Tay Ga Hoàng Gia</b><small>Tài khoản OA</small></div>
          <Line><circle cx="12" cy="12" r="10" /><path d="M12 11v6M12 7.200v.1" /></Line>
          <Line w={2.2}><path d="M2.500 5.500h19M2.500 12h19M2.500 18.500h19" /></Line>
        </div>
      </div>
      <div className="day">Hôm nay</div>
      <ZaloCard template={template} day={day} />
      <time>{String(hour).padStart(2, '0')}:00</time>
      <div className="ip"><span>Tin nhắn</span><Line><circle cx="12" cy="12" r="10" /><path d="M8 14.500c1.800 2.300 6.200 2.300 8 0M8.800 9.200v.1M15.200 9.200v.1" /></Line><Line><path d="M12 3.500v17M3.500 12h17" /></Line></div>
    </div>
  );
}
