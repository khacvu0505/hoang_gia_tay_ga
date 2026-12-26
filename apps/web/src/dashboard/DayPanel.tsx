// The main block of Chấm công: who came to work on this day, one mark per person. Every number opens the list of people behind it.
import dayjs from 'dayjs';
import { PeopleStrip } from '../charts/PeopleTicks';
import { STATUS_COLOR } from '../charts/palette';
import { useCountUp, useTween } from '../look/motion';
import { dm, weekdayIn } from '../sales/view';
import type { BranchDay } from './attendanceDay';
import type { PeopleFilter } from './dayLists';

/** Adds up the branches. Of a branch that sent nothing or was closed only the people known from elsewhere count (they helped at another branch); the others are unknown, not absent. */
export function dayTotals(branches: BranchDay[]) {
  const sent = branches.map((b) => (b.sourceStatus === 'missing' ? { ...b, staffTotal: b.present, absent: 0 } : b));
  const sum = (k: 'staffTotal' | 'present' | 'late' | 'absent' | 'early' | 'missingOut' | 'off') => sent.reduce((a, b) => a + b[k], 0);
  return { total: sum('staffTotal'), present: sum('present'), late: sum('late'), absent: sum('absent'), early: sum('early'), missingOut: sum('missingOut'), off: sum('off'), notSent: branches.filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0).length };
}
export type DayTotals = ReturnType<typeof dayTotals>;

const vn = (n: number, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });

/** Only what the numbers beside it do not say: is this day worse than most? Less than one person apart = the same. */
export function dayStory(t: DayTotals, average: number | null): { text: string; strong?: boolean }[] {
  const out: { text: string; strong?: boolean }[] = [];
  if (!t.absent) out.push({ text: t.late ? 'Không ai vắng. ' : 'Không ai vắng, không ai trễ. ', strong: true });
  else {
    const apart = average === null ? null : t.absent - average;
    const most = Math.round(average ?? 0);
    out.push({ text: `${t.absent} người vắng`, strong: true });
    out.push({ text: apart === null ? '. ' : Math.abs(apart) < 1 ? ', như mọi ngày. ' : `, ${apart > 0 ? 'nhiều' : 'ít'} hơn mọi ngày (thường ${most ? `khoảng ${most}` : 'không ai'}). ` });
  }
  if (t.notSent) out.push({ text: `${t.notSent} chi nhánh chưa gửi, chưa tính vào đây. ` });
  return out;
}

export function DayPanel({ totals: t, date, average, onList, onBranches }: { totals: DayTotals; date: string; average: number | null; onList: (f: PeopleFilter) => void; onBranches?: () => void }) {
  const k = useCountUp();
  const n = useTween({ v: [t.present, t.total] });
  const part = (key: PeopleFilter, count: number, word: string, color: string) => (
    <button type="button" className="hg-b" onClick={() => onList(key)}>
      <i className="hg-key" style={{ background: color }} />
      <b>{count}</b> {word}
    </button>
  );
  return (
    <section className="hg-panel">
      <div className="hg-top">
        <div>
          <p className="hg-lb">
            Đi làm {weekdayIn(date)} {dm(date)}
          </p>
          <div className="hg-n hg-big">
            {vn(Math.round(n.v[0]! * k))}
            <small>/ {vn(Math.round(n.v[1]!))} người</small>
          </div>
        </div>
        <p className="hg-say">
          {dayStory(t, average).map((p, i) => (p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}
          {onBranches && t.absent + t.late > 0 && (
            <button type="button" className="hg-b hg-lk" onClick={onBranches}>
              Xem từng chi nhánh
            </button>
          )}
        </p>
        <div className="hg-side">
          <button type="button" className="hg-b" onClick={() => onList('early')}>
            Về sớm <span className="hg-n">{t.early}</span>
          </button>
          <button type="button" className="hg-b" onClick={() => onList('missingOut')}>
            Thiếu giờ ra <span className="hg-n">{t.missingOut}</span>
          </button>
        </div>
      </div>
      <PeopleStrip people={t} />
      <div className="hg-lg" title={`Ngày ${dayjs(date).format('DD/MM/YYYY')}. Bấm để xem từng người.`}>
        {part('absent', t.absent, 'vắng', STATUS_COLOR.absent)}
        {part('late', t.late, 'trễ', STATUS_COLOR.late)}
        {part('on_time', t.present - t.late, 'đúng giờ', STATUS_COLOR.on_time)}
        {t.off > 0 && part('off', t.off, 'nghỉ', STATUS_COLOR.off)}
      </div>
    </section>
  );
}
