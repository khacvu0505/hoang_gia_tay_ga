// Numbers and days as the web pages write them (apps/web/src/sales/sales.ts), so an answer can be put next to the page.

const vi = (n: number, digits: number, fixed = true) =>
  n.toLocaleString('vi-VN', { minimumFractionDigits: fixed ? digits : 0, maximumFractionDigits: digits });

/** 245.800.000 → "245,8 tr"; from 1 tỷ: "5,23 tỷ". */
export const money = (vnd: number) =>
  Math.abs(vnd) >= 999_950_000 ? `${vi(vnd / 1e9, 2)} tỷ` : `${vi(vnd / 1e6, 1, false)} tr`;

/** 0.053 → "5,3%" */
export const percent = (share: number) => `${vi(share * 100, 1)}%`;

/** 0.053 → "tăng 5,3%", -0.02 → "giảm 2,0%". */
export function change(share: number): string {
  const shown = Math.round(share * 1000);
  return shown === 0 ? 'không đổi' : `${shown > 0 ? 'tăng' : 'giảm'} ${percent(Math.abs(share))}`;
}

export const oneDecimal = (n: number) => vi(n, 1);

const WEEKDAY = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
const dmy = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** "thứ Ba 22/12/2026" */
export const day = (d: string) => `${WEEKDAY[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${dmy(d)}`;
/** "16/12/2026–22/12/2026" */
export const range = (from: string, to: string) => (from === to ? day(from) : `${dmy(from)}–${dmy(to)}`);

export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);

/** "Nồi Tay Ga · 900 Tỉnh Lộ 10" → "900 Tỉnh Lộ 10" */
export const address = (name: string) => name.split(' · ').at(-1)!;

const MOST_NAMES = 5;
/** What is missing on the newest day. The same sentences as `bookGaps` in apps/web/src/sales/view.ts: Tổng quan, Kinh doanh and Zalo must say the same. */
export function bookGaps(noBook: string[], waits: string[], date: string): string[] {
  const line = (names: string[], what: string) => {
    const more = names.length - MOST_NAMES;
    return names.length ? [`${names.length} chi nhánh ${what} ngày ${date.slice(8)}/${date.slice(5, 7)}: ${names.slice(0, MOST_NAMES).map(address).join(', ')}${more > 0 ? ` và ${more} chi nhánh khác` : ''}`] : [];
  };
  return [...line(noBook, 'chưa có sổ thu'), ...line(waits, 'chờ duyệt sổ thu')];
}
