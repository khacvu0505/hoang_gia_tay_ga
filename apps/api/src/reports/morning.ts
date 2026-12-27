// The daily message for the chủ công ty, as plain text for Zalo: who is late and who is absent today, then the month so far next to the same days
// of the month before. Read on a phone, so shops go by their address, the way the client calls them.
import { address, bookGaps, change, money } from '../assistant/words.js';
import { addSides, changeOf, type Side } from '../sales/change.js';

/** Zalo takes 2,000 characters. */
export const MAX_TEXT = 2000;
const MAX_STORES = 5;
const MAX_DOWN = 3;

type Person = { name: string; branch: string };
export type MorningInput = {
  today: string; // YYYY-MM-DD, in Vietnam
  /** Written before noon: "Sáng 24/12". */
  morning: boolean;
  /** null: nobody's punches of today are here. Older days are never shown instead. */
  attendance: {
    staffTotal: number;
    present: number;
    late: (Person & { firstIn: string | null; lateMin: number })[]; // most minutes first
    off: number; // on a day off: not in staffTotal, not absent
    absent: Person[]; // no punch so far; people of a shop that has not sent are not in here
    notSent: string[]; // shops
  } | null;
  /** The month up to the newest day that is over. null: no sổ thu yet. `noBook`, `waits`: shops without a sổ thu for that day, and those whose lines all wait. */
  sales: { from: string; to: string; beforeFrom: string; beforeTo: string; noBook: string[]; waits: string[]; branches: (Side & { name: string })[] } | null;
  /** Address of the web, when it is online. */
  link?: string;
};

export function morningText(input: MorningInput): string {
  const { late = [], absent = [] } = input.attendance ?? {};
  // Everyone by name; only when that is too long for Zalo, as many as fit.
  for (let names = Math.max(late.length, absent.length); ; names--) {
    const text = write(input, names);
    if (text.length <= MAX_TEXT || names === 0) return text.slice(0, MAX_TEXT);
  }
}

function write({ today, morning, attendance: a, sales, link }: MorningInput, names: number): string {
  const blocks = [`[Hoàng Gia] ${morning ? 'Sáng' : 'Ngày'} ${dm(today)}`];
  if (!a) blocks[0] += '\nChưa có chấm công hôm nay.';
  else {
    blocks[0] += `\nCó mặt ${a.present}/${a.staffTotal} · Trễ ${a.late.length} · Vắng ${a.absent.length}${a.off ? ` · Nghỉ ${a.off}` : ''}`;
    if (a.late.length) blocks.push(list(`ĐI TRỄ (${a.late.length})`, a.late, names, (p) => `${who(p)}: vào ${p.firstIn}, trễ ${p.lateMin} phút`, 'người'));
    if (a.absent.length) blocks.push(list(`VẮNG, CHƯA CHẤM CÔNG (${a.absent.length})`, a.absent, names, who, 'người'));
    if (a.notSent.length) blocks.push(list(`CHI NHÁNH CHƯA GỬI CHẤM CÔNG (${a.notSent.length})`, a.notSent, MAX_STORES, address, 'chi nhánh'));
  }
  if (sales) blocks.push(salesText(sales));
  if (link) blocks.push(`Xem chi tiết: ${link}`);
  return blocks.join('\n\n');
}

/** Same numbers as the tab "Tháng" on Kinh doanh. Too little in the month before to compare: only this month, not a word about the other (user, 24/12). */
function salesText({ from, to, beforeFrom, beforeTo, noBook, waits, branches }: NonNullable<MorningInput['sales']>): string {
  const all = addSides(branches);
  const share = changeOf(all);
  const down = branches
    .map((b) => ({ name: address(b.name), share: changeOf(b) }))
    .filter((b): b is { name: string; share: number } => b.share !== null && Math.round(b.share * 1000) < 0)
    .sort((x, y) => x.share - y.share)
    .slice(0, MAX_DOWN);
  return [
    `KINH DOANH ${days(from, to)}`,
    `Thu ${money(all.total)}`,
    ...(share === null
      ? []
      : [
          `${upper(change(share))} so với ${days(beforeFrom, beforeTo)} (${money(all.before)})`,
          ...(all.matched < all.days ? [`Chỉ so được ${Math.floor((all.matched / all.days) * 100)}% số ngày, các ngày còn lại tháng trước chưa có sổ thu`] : []),
          ...(down.length ? ['Giảm nhiều nhất:', ...down.map((b) => `• ${b.name}: ${change(b.share)}`)] : []),
        ]),
    ...bookGaps(noBook, waits, to),
  ].join('\n');
}

const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
/** "01–23/12"; both ends are always in the same month here. */
const days = (from: string, to: string) => (from === to ? dm(to) : `${from.slice(8)}–${dm(to)}`);
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);
const who = (p: Person) => `${p.name} (CN ${address(p.branch)})`;

/** The first `max` one by one, the rest as a number. */
function list<T>(title: string, all: T[], max: number, line: (x: T) => string, what: string): string {
  const more = all.length - max;
  return [title, ...all.slice(0, max).map((x) => `• ${line(x)}`), ...(more > 0 ? [`• và ${more} ${what} khác`] : [])].join('\n');
}
