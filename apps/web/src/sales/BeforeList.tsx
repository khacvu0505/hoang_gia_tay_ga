// "So với trước đây": each period next to the one before, as plain lines. What cannot be compared is one sentence, not an empty row.
import { Change } from '../look/Look';
import { GhostRows } from '../look/Waiting';
import { type Past, splitPast } from './before';
import { comparedShare } from './compare';
import { vndExact } from './sales';
import './sales.css';

/** `rows` null = still loading. `old`: the numbers of another day, new ones are on their way. */
export function BeforeList({ rows, err, old }: { rows: Past[] | null; err: string | null; old?: boolean }) {
  const { shown, not } = splitPast(rows ?? []);
  return (
    <section className={old ? 'hg-card sl-past hg-old' : 'hg-card sl-past'} aria-busy={old || (!rows && !err)}>
      <h2 className="hg-h">So với trước đây</h2>
      {err ? <p className="hg-lb">Không tải được phần so sánh: {err}</p> : !rows && <GhostRows />}
      {shown.length > 0 && (
        <ul>
          {shown.map(({ key, name, than, line }) => (
            <li key={key} title={`${line.dates} so với ${line.datesBefore}`}>
              <b>{name}</b>
              <span className="hg-n">
                <Change share={line.change} />
              </span>
              <small>
                {vndExact(line.now)}, {than} {vndExact(line.before)}
                {line.matched < line.days && `. Chỉ so được ${comparedShare(line)} số ngày`}
              </small>
            </li>
          ))}
        </ul>
      )}
      {not && <p className="hg-lb">{not}</p>}
      {shown.length > 0 && <p className="hg-lb">Chỉ tính những ngày có sổ thu ở cả hai bên.</p>}
    </section>
  );
}
