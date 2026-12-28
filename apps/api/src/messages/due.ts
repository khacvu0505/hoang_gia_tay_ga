// Who gets which message on which day. Counted from the last approved repair. Days are 'YYYY-MM-DD', Vietnam days.

export type Wait = { n: number; unit: 'day' | 'month' };
/** `hour`: full hour, Vietnam time. `liveFrom` is null for a Nháp. No `endDay`: runs until somebody stops it. */
export type Message = { id: number; wait: Wait; hour: number; endDay: string | null; liveFrom: string | null };
export type MessageState = 'draft' | 'soon' | 'running' | 'ended';
/** `done`: ids of the messages this person already had for this repair, or in the last LATE_DAYS (the day of the repair may have been corrected). */
export type Visitor = { customerId: number; phone: string; lastRepair: string; done: number[] };
export type Due = Omit<Visitor, 'done'> & { messageId: number };

/** A sổ thu approved a few days late still counts; after this many days the message makes no sense any more. */
export const LATE_DAYS = 3;
/** The hours the page offers. Zalo takes promotions from 7:00 to 22:00. */
export const SEND_HOURS = Array.from({ length: 13 }, (_, i) => 8 + i);
/** Nothing goes out from this hour on, also when the server was off before. */
export const LAST_HOUR = 22;
export const atHour = (day: string, hour: number) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00+07:00`);

const DAY = 86_400_000;
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);

/** Same day of another month, or its last day: 31/08 + 6 months = 28/02. */
function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

export const sendDay = (lastRepair: string, wait: Wait) => (wait.unit === 'day' ? addDays(lastRepair, wait.n) : addMonths(lastRepair, wait.n));

/** Pressing "Chạy" on `today`: the first sending is tomorrow at the earliest, also when the start day has passed. */
export const liveFromOf = (startDay: string, today: string) => {
  const tomorrow = addDays(today, 1);
  return startDay > tomorrow ? startDay : tomorrow;
};

/** `day`: the day of the next sending. The end day itself still sends. */
export function stateOf(m: Pick<Message, 'liveFrom' | 'endDay'>, day: string): MessageState {
  if (!m.liveFrom) return 'draft';
  if (m.endDay && m.endDay < day) return 'ended';
  return m.liveFrom > day ? 'soon' : 'running';
}

/** First day to send that still counts on `day`. People whose day was before `liveFrom` never get it, unless they come back and the count starts again. */
const firstDay = (liveFrom: string, day: string) => {
  const late = addDays(day, -LATE_DAYS);
  return liveFrom > late ? liveFrom : late;
};

export function isDue(m: Message, lastRepair: string, day: string): boolean {
  if (stateOf(m, day) !== 'running') return false;
  const on = sendDay(lastRepair, m.wait);
  return on >= firstDay(m.liveFrom!, day) && on <= day;
}

/** Days of the last repair to ask the database for: never too few, up to 3 too many because months differ in length. isDue decides. null: not running. */
export function repairRange(m: Message, day: string): { from: string; to: string } | null {
  if (stateOf(m, day) !== 'running') return null;
  const back: Wait = { n: -m.wait.n, unit: m.wait.unit };
  return { from: sendDay(firstDay(m.liveFrom!, day), back), to: addDays(sendDay(day, back), m.wait.unit === 'month' ? 3 : 0) };
}

/** The sendings of `day`. At most one a day for a person: the shorter wait goes first, the other can still go the next day (LATE_DAYS). */
export function pickDue(messages: Message[], visitors: Visitor[], day: string): Due[] {
  const order = messages.toSorted((a, b) => sendDay(day, a.wait).localeCompare(sendDay(day, b.wait)) || a.id - b.id);
  return visitors.flatMap(({ done, ...who }) => {
    const m = order.find((x) => !done.includes(x.id) && isDue(x, who.lastRepair, day));
    return m ? [{ messageId: m.id, ...who }] : [];
  });
}
