// What stands on a page while its numbers are on their way: the name of the page at once, and grey blocks where the numbers will be, in the shape of that page.
// Nothing shows for the first 0.3 s, so a quick answer never flashes. Pieces: FrameParts.tsx. Plan: plans/2026-12-27-loading-states.md
import type { ReactNode } from 'react';
import { greeting } from '../text';
import { useClock } from './clock';
import { Bar, Box, DayCount, DayPeople, Days, GhostRows, List, Money, PaySums, People, Room, Say, Todo } from './FrameParts';
import { useLeave } from './leave';
import { PageHead } from './Look';

export { GhostRows, Room } from './FrameParts';

const BODY = {
  overview: (
    <>
      <div className="fr-two">
        <Money under={[43, 68]}>
          <div className="fr-wide">
            <Days />
            <Box d={36}><Bar w={104} h={12} /></Box>
          </div>
        </Money>
        <Todo />
      </div>
      <section className="hg-panel fr-phone">
        <Bar w={190} h={18} />
        <Days />
        <Box d={48}><Bar w={104} h={12} /></Box>
      </section>
      <People />
    </>
  ),
  day: <><DayCount /><DayPeople /></>,
  sales: (
    <>
      <Money facts={2} under={[20, 45]} />
      <div className="fr-two">
        <section className="hg-card"><Box d={32}><Bar w={190} h={18} /></Box><Days /></section>
        <section className="hg-card"><Box d={32}><Bar w={150} h={18} /></Box><GhostRows n={5} d={64} kind="two" /><Box d={29} /></section>
      </div>
      <section className="hg-card">
        <Bar w={230} h={20} />
        <Box d={34} p={55}><Bar w={330} h={12} /></Box>
        <GhostRows n={12} d={47} p={83} kind="kpi" />
      </section>
    </>
  ),
  payroll: (
    <>
      <PaySums />
      <section className="hg-card">
        <Box d={52} p={142}><Bar w={210} h={20} /><Bar w={330} h={44} /></Box>
        <GhostRows n={14} d={47} p={68} kind="two" />
      </section>
    </>
  ),
  messages: (
    <>
      <section className="hg-card fr-note"><Bar w="60%" h={14} /></section>
      <section className="hg-panel"><Box d={86} p={190}><Bar w={150} h={46} /><Bar w={330} h={18} /></Box></section>
      <section className="hg-card"><GhostRows n={4} d={100} p={150} kind="two" /></section>
    </>
  ),
  branch: (
    <>
      <Money facts={2} under={[20, 65]} act />
      <div className="fr-two">
        <section className="hg-card"><Box d={58} p={66}><Bar w={110} h={18} /><Bar w={170} h={44} /></Box><Days /><Box d={60} p={110}><Bar w={190} h={44} /></Box></section>
        <section className="hg-card"><Box d={32}><Bar w={150} h={18} /></Box><GhostRows n={6} d={64} kind="two" /><Box d={29} /></section>
      </div>
      <List n={4} />
    </>
  ),
};
export type FrameKind = keyof typeof BODY;
/** The blocks of a page whose header is already there. `cards`: for a page of lists, rows of cards with the number of lines in each. */
export function FrameBody({ kind, cards = [[12]] }: { kind?: FrameKind; cards?: number[][] }) {
  const clock = useClock();
  return (
    <div ref={useLeave<HTMLDivElement>()} className="hg-frame" style={clock} aria-busy>
      {kind
        ? BODY[kind]
        : cards.map((row, i) => (
            <div key={i} className={row.length > 1 ? 'fr-half' : undefined}>
              {row.map((n, k) => <List key={k} n={n} />)}
            </div>
          ))}
    </div>
  );
}

/** `say`: lines under the name on a computer and a phone; `rooms`: the filters beside it; `under`: what is below, before the first block. */
type Shape = { kind?: FrameKind; cards?: number[][]; say?: ReactNode; rooms?: ReactNode; under?: ReactNode; narrow?: boolean };
const SHAPES: Record<string, Shape> = {
  overview: { kind: 'overview', say: <Say p={2} big />, rooms: <div className="hg-pair"><Room w={176} h={50} /><Room w={176} h={50} /></div> },
  attendance: { kind: 'day', say: <Say d={2} />, rooms: <><Room w={190} /><Room w={512} row /></>, under: <Room w={460} /> },
  'attendance-month': { say: <Say p={2} />, rooms: <><Room w={190} /><Room w={134} /><Room w={290} row /></>, under: <Room w={460} /> },
  sales: { kind: 'sales', say: <Say />, rooms: <><Room w={512} h={48} row /><Room w={150} /></> },
  branch: { kind: 'branch', say: <Say />, rooms: <><Room w={296} row /><Room w={150} /><Room w={74} /></> },
  payroll: { kind: 'payroll', rooms: <><Room w={190} row /><Room w={290} row /></> },
  customers: { say: <Say d={2} p={3} />, under: <Room w={340} h={36} /> },
  upload: { cards: [[5], [4]] },
  ledger: { cards: [[8]], say: <Say p={2} />, rooms: <Room w={134} h={36} />, under: <Room w={360} h={36} /> },
  messages: { kind: 'messages', say: <Say p={3} /> },
  catalog: { say: <Say d={2} p={3} />, under: <Room w={230} h={36} /> },
  rules: { cards: [[8, 8], [3]], say: <Say d={2} p={4} /> },
  closures: { cards: [[9, 9]], say: <Say d={2} p={4} /> },
  'kpi-targets': { cards: [[16]], say: <Say p={2} />, rooms: <Room w={180} h={36} />, under: <Room w={2000} h={48} /> },
  sources: { cards: [[3, 3], [2], [4]], say: <Say /> },
  users: { cards: [[5]], say: <Say p={2} />, rooms: <Room w={134} h={36} /> },
  notifications: { say: <Say p={2} />, narrow: true },
  log: { cards: [[2], [6]], say: <Say />, rooms: <Room w={104} h={36} /> },
};
/** A page before its numbers. The same places and name as the real one, so nothing jumps when it comes. `page`: its key in App, or 'branch' for the sales of one. */
export function PageFrame({ page, title, above }: { page: string; title: ReactNode; above?: ReactNode }) {
  const clock = useClock();
  const { say, rooms, under, narrow, kind, cards } = SHAPES[page] ?? {};
  return (
    <div ref={useLeave<HTMLDivElement>()} className="hg-page hg-wait" style={narrow ? { ...clock, maxWidth: 640 } : clock}>
      <PageHead title={title} above={above} actions={rooms}>{say}</PageHead>
      {under}
      <FrameBody kind={kind} cards={cards} />
    </div>
  );
}
export const OverviewFrame = () => <PageFrame page="overview" title={greeting()} />;
export const AttendanceFrame = () => <PageFrame page={window.location.hash.includes('month=') ? 'attendance-month' : 'attendance'} title="Chấm công" />;
export const SalesFrame = () => <PageFrame page="sales" title="Kinh doanh" />;
/** `title`: not known before the list of branches is there. */
export const BranchFrame = ({ title = <Room w={260} h={27} />, above }: { title?: ReactNode; above?: ReactNode }) => <PageFrame page="branch" title={title} above={above ?? <Box d={36} p={44} />} />;
