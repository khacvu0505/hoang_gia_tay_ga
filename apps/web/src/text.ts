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
