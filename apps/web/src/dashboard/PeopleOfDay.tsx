// "Ai vắng, ai trễ": the same people in two orders, one at a time: by person (to call them) or by branch (to call the branch).
import { useContext, useState } from 'react';
import { Seg } from '../look/Look';
import { ROOMY, useMedia } from '../look/screen';
import { OpenStaffCtx, StaffLink, StaffMonthCtx } from '../search/staffLink';
import { dm, weekday } from '../sales/view';
import { addressOf } from '../text';
import type { BranchDay, TopLate } from './attendanceDay';
import { BranchDayBoard, toAsk } from './BranchDayBoard';
import type { PeopleFilter, Person } from './dayLists';

const MOST = 12; // names in one list; a button opens the rest
const LATE = 6; // where a person takes two lines: the latest ones first; more only when the list of who is absent is longer, so that both end at about the same height

type Props = { date: string; branches: BranchDay[]; people: Person[]; /** late 3 times or more in the 7 days up to this one */ often: TopLate[]; onOpen: (b: BranchDay) => void; onList: (f: PeopleFilter) => void };

export function PeopleOfDay({ date, branches, people, often, onOpen, onList }: Props) {
  const [by, setBy] = useState<'person' | 'branch'>('person');
  const oneLine = useMedia(ROOMY);
  const { absent, late } = toAsk(branches, people);
  const street = new Map(branches.map((b) => [b.code, addressOf(b.name)]));
  const times = new Map(often.map((t) => [t.staffId, t.lateDays]));
  return (
    <section className="hg-card cc-who">
      <div className="cc-head">
        <div>
          <h2 className="hg-h">Ai vắng, ai trễ</h2>
          <p className="hg-lb">{weekday(date)} {dm(date)}</p>
        </div>
        <Seg label="Xem theo" value={by} onChange={setBy} options={[{ value: 'person', label: 'Theo người' }, { value: 'branch', label: 'Theo chi nhánh' }]} />
      </div>
      {by === 'branch' ? (
        <BranchDayBoard branches={branches} people={people} onOpen={onOpen} />
      ) : (
        <div className={oneLine ? 'cc-two one' : 'cc-two'}>
          <Names people={absent} word="vắng" most={MOST} street={street} onAll={() => onList('absent')} />
          <Names people={late} word="trễ" most={oneLine ? MOST : Math.min(MOST, Math.max(LATE, absent.length))} street={street} times={times} onAll={() => onList('late')} />
        </div>
      )}
    </section>
  );
}

/** `times`: this is the list of who is late, with the minutes. */
function Names({ people, word, most, street, times, onAll }: { people: Person[]; word: string; most: number; street: Map<string, string>; times?: Map<number, number>; onAll: () => void }) {
  const open = useContext(OpenStaffCtx);
  const month = useContext(StaffMonthCtx);
  const shown = people.length > most + 1 ? people.slice(0, most) : people; // a button for one person more would take the place of that person
  return (
    <div>
      <h3>{people.length > 0 ? <><b className={times ? 'hg-n o' : 'hg-n'}>{people.length}</b> người {word}</> : `Không ai ${word}`}</h3>
      <ul className="cc-p">
        {shown.map((p) => (
          <li key={p.staffId} onClick={() => open(p.staffId, month)}>
            <div>
              <StaffLink id={p.staffId}>{p.name}</StaffLink>
              <small>{street.get(p.branchCode) ?? p.branchCode}</small>
            </div>
            {times && (
              <span>
                <i>
                  <b className="hg-n">{p.lateMin}</b> phút
                </i>
                {times.has(p.staffId) && <em>{times.get(p.staffId)} lần trong 7 ngày</em>}
              </span>
            )}
          </li>
        ))}
      </ul>
      {people.length > shown.length && (
        <button type="button" className="hg-b hg-lk cc-rest" onClick={onAll}>
          Xem đủ {people.length} người {word}
        </button>
      )}
    </div>
  );
}
