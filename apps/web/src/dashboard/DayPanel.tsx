// The main block of Chấm công: who came to work on this day, and four numbers beside a usual day. Every number opens the people behind it.
import { useCountUp, useTween } from '../look/motion';
import { dm, weekdayIn } from '../sales/view';
import type { BranchDay } from './attendanceDay';
import type { PeopleFilter } from './dayLists';
import { besideUsual, type Counted } from './usual';

/** Adds up the branches. Of a branch that sent nothing or was closed only the people known from elsewhere count (they helped at another branch); the others are unknown, not absent. */
export function dayTotals(branches: BranchDay[]) {
  const sent = branches.map((b) => (b.sourceStatus === 'missing' ? { ...b, staffTotal: b.present, absent: 0 } : b));
  const sum = (k: 'staffTotal' | 'present' | 'late' | 'absent' | 'early' | 'missingOut' | 'off') => sent.reduce((a, b) => a + b[k], 0);
  return { total: sum('staffTotal'), present: sum('present'), late: sum('late'), absent: sum('absent'), early: sum('early'), missingOut: sum('missingOut'), off: sum('off'), notSent: branches.filter((b) => b.sourceStatus === 'missing' && b.staffTotal > 0).length };
}
export type DayTotals = ReturnType<typeof dayTotals>;

const FACTS: [key: Counted, word: string][] = [['absent', 'Vắng'], ['late', 'Trễ'], ['early', 'Về sớm'], ['missingOut', 'Không chấm ra']];

/** `usual` null = nothing to compare with: then only the numbers stand there. */
export function DayPanel({ totals: t, date, usual, onList }: { totals: DayTotals; date: string; usual: Record<Counted, number> | null; onList: (f: PeopleFilter) => void }) {
  const k = useCountUp();
  const n = useTween({ v: [t.present, t.total] });
  return (
    <section className="hg-panel cc-day">
      <div>
        <p className="hg-lb">
          Đi làm {weekdayIn(date)} {dm(date)}
        </p>
        <div className="hg-n hg-big">
          {Math.round(n.v[0]! * k)}
          <small>/ {Math.round(n.v[1]!)} người</small>
        </div>
        {t.off > 0 && (
          <button type="button" className="hg-b hg-lk" onClick={() => onList('off')}>
            {t.off} người nghỉ theo bảng công
          </button>
        )}
      </div>
      <ul className="cc-facts">
        {FACTS.map(([key, word]) => {
          const inside = (
            <>
              <span className="w">{word}</span>
              <b className={key === 'late' && t.late > 0 ? 'hg-n o' : 'hg-n'}>{t[key]}</b>
              {usual && <small>{besideUsual(t[key], usual[key])}</small>}
            </>
          );
          return (
            <li key={key}>
              {t[key] > 0 ? (
                <button type="button" className="hg-b" title="Xem từng người" onClick={() => onList(key)}>
                  {inside}
                </button>
              ) : (
                <div>{inside}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
