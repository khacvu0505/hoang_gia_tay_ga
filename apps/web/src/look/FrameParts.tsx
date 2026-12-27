// The grey pieces a frame is built from (Waiting.tsx puts them together). Sizes follow the real blocks: when one of those changes, change its piece here too.
// `d` / `p`: height or number of lines on a computer / on a phone. Styles: frames.css
import type { CSSProperties, ReactNode } from 'react';
import './waiting.css';
import './frames.css';

const vars = (v: Record<string, number | string>) => v as CSSProperties;
export const Bar = ({ w, h, kind = '' }: { w: number | string; h: number; kind?: '' | 'st' | 'solid' }) => <i className={`hg-sk ${kind}`} style={{ width: w, height: h }} />;
export const Box = ({ d, p = d, children, className = '' }: { d: number; p?: number; children?: ReactNode; className?: string }) => (
  <div className={`fr-box ${className}`} style={vars({ '--d': `${d}px`, '--p': `${p}px` })}>
    {children}
  </div>
);
/** Room for a filter or a button beside the name. */
export const Room = ({ w, h = 44, row }: { w: number; h?: number; /** a row of its own on a phone */ row?: boolean }) => <i className={row ? 'hg-room row' : 'hg-room'} style={{ width: w, height: h }} />;
/** The lines under the name of a page. */
export const Say = ({ d = 1, p = d, big }: { d?: number; p?: number; big?: boolean }) => <i className={big ? 'fr-say big' : 'fr-say'} style={vars({ '--d': d, '--p': p })} />;

/** Grey rows, for a list or a table. `n`: how many; `d`, `p`: height of one. kpi = a bar in the middle, two = two lines each. */
export const GhostRows = ({ n = 8, d = 37, p = d, kind = '' }: { n?: number; d?: number; p?: number; kind?: '' | 'kpi' | 'two' }) => (
  <div className={`hg-ghost ${kind}`} role="status" style={vars({ '--n': n, '--d': `${d}px`, '--p': `${p}px` })}>
    <span className="hg-sr">Đang tải</span>
  </div>
);
export const List = ({ n }: { n?: number }) => (
  <section className="hg-card">
    <Bar w="150px" h={20} />
    <GhostRows n={n} />
  </section>
);

const Fact = () => (
  <div>
    <Bar w={96} h={12} />
    <Bar w={84} h={26} />
  </div>
);
/** The month against its KPI. `facts`: numbers at the right; `under`: height of the line under the bar. */
export const Money = ({ facts = 1, under, act, children }: { facts?: 1 | 2; under: [d: number, p: number]; act?: boolean; children?: ReactNode }) => (
  <section className="hg-panel">
    <div className={facts === 2 ? 'fr-top wrap' : 'fr-top'} style={vars({ '--f': act ? '60px' : '108px' })}>
      <div className="fr-big">
        <Bar w={130} h={12} />
        <Bar w={176} h={46} />
        <Bar w={230} h={14} />
      </div>
      <div className="fr-facts">
        <Fact />
        {facts === 2 && <Fact />}
      </div>
    </div>
    <div className="fr-kpi">
      <Bar w="100%" h={14} kind="solid" />
    </div>
    <Box d={under[0]} p={under[1]} className="fr-under">
      <Bar w={190} h={12} />
      <Bar w={210} h={12} />
    </Box>
    {act && <Box d={56} p={44}><Bar w={220} h={44} /></Box>}
    {children}
  </section>
);
/** The days of a month as columns, with the line above them. */
export const Days = () => (
  <>
    <Box d={26} p={47}>
      <Bar w={260} h={12} />
    </Box>
    <div className="fr-cols">
      <i className="hg-sk" />
    </div>
  </>
);
/** "Cần chú ý". */
export const Todo = () => (
  <section className="hg-card fr-todo">
    <Bar w={110} h={18} />
    {[78, 58, 70].map((w) => (
      <div key={w}>
        <Bar w={40} h={40} />
        <span>
          <Bar w={`${w}%`} h={13} />
          <Bar w={`${w + 18}%`} h={11} />
        </span>
      </div>
    ))}
  </section>
);
/** "Đi làm": the number, then who is absent and who is late. */
export const People = () => (
  <section className="hg-panel fr-people">
    <div>
      <Bar w={130} h={12} />
      <Bar w={170} h={40} />
      <Bar w={104} h={12} />
    </div>
    {[0, 1].map((k) => (
      <div key={k}>
        <Bar w={120} h={16} />
        <ul>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <li key={i}>
              <Bar w={112} h={12} />
              <Bar w={92} h={10} />
            </li>
          ))}
        </ul>
      </div>
    ))}
  </section>
);
/** Chấm công of one day: the count with a tick for each person, then the branches beside who to ask. */
export const DayCount = () => (
  <section className="hg-panel">
    <Box d={102} p={211} className="fr-count">
      <div className="fr-big">
        <Bar w={130} h={12} />
        <Bar w={190} h={46} />
      </div>
      <Bar w={250} h={14} />
      <div className="fr-facts">
        <Bar w={92} h={34} />
      </div>
    </Box>
    <Box d={58} p={92}>
      <Bar w="100%" h={46} kind="st" />
    </Box>
    <Box d={30} p={44}>
      <Bar w={230} h={12} />
    </Box>
  </section>
);
export const DayBoard = () => (
  <div className="fr-board">
    <section>
      <div>
        <Bar w={140} h={24} />
        <GhostRows n={14} d={31} p={48} />
      </div>
      <div>
        <Bar w={140} h={24} />
        <GhostRows n={6} d={31} p={59} />
        <Bar w={140} h={24} />
        <GhostRows n={10} d={31} p={59} />
      </div>
    </section>
  </div>
);
