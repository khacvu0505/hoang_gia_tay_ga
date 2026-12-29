// The words of the warning when photos do not come in, or are not read, by themselves.
export type Health = { telegram: { codes: string[]; why: string } | null; reading: string | null };

/** One warning at a time: when nothing comes in there is nothing new to read. No codes = all branches. null = no warning. */
export function troubleText(h: Health): { title: string; hint: string } | null {
  if (h.telegram) {
    const { codes, why } = h.telegram;
    const who = codes.length > 3 ? ` của ${codes.length} chi nhánh` : codes.length ? ` của ${codes.join(', ')}` : '';
    return { title: `Ảnh sổ thu${who} chưa tự về`, hint: `${why} Cần số gấp thì tải ảnh lên bằng tay.` };
  }
  return h.reading ? { title: 'Phần mềm chưa đọc được ảnh sổ thu mới', hint: `${h.reading} Cần số gấp thì gõ tay theo ảnh.` } : null;
}
