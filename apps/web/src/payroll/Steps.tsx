// The calculation of one person in plain words, from a full month to what is paid out.
import type { Attendance, Pay, Rule } from './calc';
import { type Line, stepsOf, vnd } from './pay';

export function Steps({ line, attendance, pay, rule }: { line: Line; attendance: Attendance | null; pay: Pay; rule: Rule }) {
  if (pay.beforeFine === null) return <p style={{ margin: 0 }}>Chưa có chấm công của người này. Hãy gõ số ngày nghỉ, hoặc số ngày đi làm, ở mục Ngày công.</p>;
  const net = pay.net ?? pay.beforeFine;
  return (
    <div aria-live="polite">
      {stepsOf(line, attendance, pay, rule).map((s) => (
        <div key={s.label} style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span>{s.label}</span>
            <span className="hg-n">{s.amount ? vnd(s.amount) : '–'}</span>
          </div>
          {s.note && <div className="hg-lb">{s.note}</div>}
        </div>
      ))}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, paddingTop: 10 }}>
        <b>Thực nhận</b>
        <span className="hg-n" style={{ fontSize: 24, color: net < 0 ? 'var(--down)' : 'var(--ink)' }}>{vnd(net)} đ</span>
      </div>
      {net < 0 && <p className="hg-lb">Tạm ứng và các khoản trừ nhiều hơn thu nhập của tháng.</p>}
    </div>
  );
}
