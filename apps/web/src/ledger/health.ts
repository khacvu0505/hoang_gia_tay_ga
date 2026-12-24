// The words of the warning when photos do not come in, or are not read, by themselves.
import dayjs from 'dayjs';

export type Health = { drive: { since: string; codes: string[]; all: boolean; why: string } | null; reading: string | null };

/** One warning at a time: without Drive there is nothing new to read. null = no warning. */
export function troubleText(h: Health): { title: string; hint: string } | null {
  if (h.drive) {
    const { all, codes, since, why } = h.drive;
    const who = all ? '' : codes.length > 3 ? ` của ${codes.length} chi nhánh` : ` của ${codes.join(', ')}`;
    return { title: `Ảnh sổ thu${who} chưa tự về từ ${dayjs(since).format('HH:mm DD/MM')}`, hint: `${why} Cần số gấp thì tải ảnh lên bằng tay.` };
  }
  return h.reading ? { title: 'Phần mềm chưa đọc được ảnh sổ thu mới', hint: `${h.reading} Cần số gấp thì gõ tay theo ảnh.` } : null;
}
