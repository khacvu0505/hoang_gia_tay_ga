/** Lowercase, no Vietnamese accents, so "nguyen van" matches "Nguyễn Văn". Same rule as the API's search. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();
}

/** The street part of a branch name: "Tay Ga Hoàng Gia · 135 Nguyễn Chí Thanh" → "135 Nguyễn Chí Thanh". */
export const addressOf = (name: string) => name.split(' · ').at(-1)!;

/** For a Select with showSearch: typing "nguyen" finds "Nguyễn". */
export const foldSearch = {
  filterOption: (input: string, option?: { label?: unknown }) => fold(String(option?.label ?? '')).includes(fold(input)),
};

/** For every day box: shown as 05/12/2026; a typed 5/12/2026 counts too (antd drops, without a word, what does not fit exactly). */
export const DAY_FORMATS = ['DD/MM/YYYY', 'D/M/YYYY', 'DD/M/YYYY', 'D/MM/YYYY'];
export const TIME_FORMATS = ['HH:mm', 'H:mm'];
export const TIME_DAY_FORMATS = TIME_FORMATS.flatMap((t) => DAY_FORMATS.map((d) => `${t} ${d}`));

/** A typed number the Vietnamese way, as text a computer reads: "1.234" and "1.234,5" have thousands dots, "12,5" and "12.5" a decimal. */
export const plainNumber = (typed: string) => typed.replace(/\s/g, '').replace(/\.(?=\d{3}(?!\d))/g, '').replace(',', '.');

/** Tổng quan starts with it. By the time in Vietnam. */
export function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}
