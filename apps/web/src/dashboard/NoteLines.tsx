// The quiet lines on top of Chấm công. Which ones and their words: dayNotes.ts
import { go } from '../App';
import type { DayNote } from './dayNotes';

const ACT = { upload: 'Nhập chấm công', closures: 'Xem lịch nghỉ', errors: 'Trả lời' };

export function NoteLines({ notes }: { notes: DayNote[] }) {
  if (notes.length === 0) return null;
  return (
    <ul className="cc-notes">
      {notes.map(({ key, before, strong, rest, act }) => (
        <li key={key}>
          {before}
          <b>{strong}</b>
          {rest}{' '}
          {act && (
            <button type="button" className="hg-b hg-lk" onClick={() => go(act)}>
              {ACT[act]}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
