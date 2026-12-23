// Attendance values the way people say them. The file and the API keep their own forms (2026-12-21 07:25:00, in / out).
import dayjs, { type Dayjs } from 'dayjs';

/** What the time box can start with. Same forms as the file reader (7h30 too). */
const ISO = /^(?<y>\d{4})-(?<mo>\d{1,2})-(?<d>\d{1,2})[ T]+(?<h>\d{1,2})[:h](?<mi>\d{2})(?::(?<s>\d{2}))?$/;
const VN = /^(?<d>\d{1,2})\/(?<mo>\d{1,2})\/(?<y>\d{4}) +(?<h>\d{1,2})[:h](?<mi>\d{2})(?::(?<s>\d{2}))?$/;

/** The moment a text means, or null when it is empty or cannot be a real time (25:61). */
export function readTime(text: string | undefined): Dayjs | null {
  const t = (text ?? '').trim();
  const g = (ISO.exec(t) ?? VN.exec(t))?.groups;
  if (!g) return null;
  const p = (v: string | undefined) => (v ?? '0').padStart(2, '0');
  const iso = `${g.y}-${p(g.mo)}-${p(g.d)}T${p(g.h)}:${p(g.mi)}:${p(g.s)}`;
  const d = dayjs(iso);
  return d.isValid() && d.format('YYYY-MM-DDTHH:mm:ss') === iso ? d : null; // 31/02 or 25:61 would roll over
}

/** "07:25 21/12/2026"; a text that is not a time is shown as it is. */
export const showTime = (text: string | undefined) => readTime(text)?.format('HH:mm DD/MM/YYYY') ?? text ?? '';

export function readType(text: string | undefined): 'in' | 'out' | undefined {
  const t = (text ?? '').trim().normalize('NFC').toLowerCase();
  return t === 'in' || t === 'vào' || t === 'vao' ? 'in' : t === 'out' || t === 'ra' ? 'out' : undefined;
}

export function showType(text: string | undefined): string {
  const t = readType(text);
  return t === 'in' ? 'Vào' : t === 'out' ? 'Ra' : (text ?? '');
}
