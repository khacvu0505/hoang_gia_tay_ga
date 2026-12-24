// One mark per person: absent, then late (tall), then on time (short).
import { useWidth } from '../look/motion';
import { STATUS_COLOR, type StatusKey } from './palette';

type People = { total: number; late: number; absent: number };
const kind = (i: number, p: People): StatusKey => (i < p.absent ? 'absent' : i < p.absent + p.late ? 'late' : 'on_time');
const say = (p: People) => `${p.absent} vắng, ${p.late} trễ, ${p.total - p.absent - p.late} đúng giờ`;

const TALL = 46;
const SHORT = 24;
const GAP = 10;

export function PeopleStrip({ people: p }: { people: People }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  // Marks thinner than a hair cannot be counted: more people go on more lines.
  const perLine = Math.max(1, Math.floor(W / 3.4));
  const lines = Math.max(1, Math.ceil(p.total / perLine));
  const per = Math.ceil(p.total / lines) || 1;
  const step = Math.min(W / per, 14);
  const w = Math.max(1.5, Math.min(4, step * 0.44));
  const heights = Array.from({ length: lines }, (_, l) => (l * per < p.absent + p.late ? TALL : SHORT));
  const bottom = heights.map((_, l) => heights.slice(0, l + 1).reduce((a, b) => a + b, 0) + l * GAP);
  return (
    <div ref={ref} className="hg-plot" style={{ marginTop: 18, minHeight: TALL }}>
      {W > 0 && p.total > 0 && (
        <svg height={bottom.at(-1)} role="img" aria-label={say(p)}>
          {Array.from({ length: p.total }, (_, i) => {
            const k = kind(i, p);
            const h = k === 'on_time' ? SHORT : TALL;
            return (
              <rect
                key={i}
                className="gw"
                rx="1"
                x={(i % per) * step}
                width={w}
                style={{ '--i': Math.round(i / 6), y: bottom[Math.floor(i / per)] - h, height: h, fill: STATUS_COLOR[k], transition: 'y .35s var(--ease), height .35s var(--ease), fill .35s' } as React.CSSProperties}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}
